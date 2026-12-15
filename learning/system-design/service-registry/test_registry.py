import time

import pytest
from fastapi.testclient import TestClient

from app import create_app
from client import DiscoveryClient, NoInstances
from registry import Registry


class Clock:
    def __init__(self): self.t = 100.0
    def __call__(self): return self.t


@pytest.fixture
def clock(): return Clock()


@pytest.fixture
def reg(clock): return Registry(ttl=15, clock=clock)


# ---------- registry core ----------
def test_register_and_discover(reg):
    a = reg.register("orders", "10.0.0.1", 8001)
    b = reg.register("orders", "10.0.0.2", 8001)
    reg.register("users", "10.0.0.3", 9000)
    assert {i.id for i in reg.discover("orders")} == {a.id, b.id}
    assert len(reg.discover("users")) == 1 and reg.discover("nope") == []


def test_instance_expires_after_ttl_without_heartbeat(reg, clock):
    inst = reg.register("orders", "h", 1)
    clock.t += 15
    assert reg.discover("orders")                      # exactly at the TTL: still alive
    clock.t += 0.01
    assert reg.discover("orders") == []                # expired: invisible even before any sweep ran
    assert reg.sweep() == [inst.id]
    assert reg.summary() == {}


def test_heartbeat_keeps_instance_alive_indefinitely(reg, clock):
    inst = reg.register("orders", "h", 1)
    for _ in range(20):
        clock.t += 10
        assert reg.heartbeat(inst.id)
    assert [i.id for i in reg.discover("orders")] == [inst.id]


def test_heartbeat_after_expiry_is_rejected_so_the_instance_reregisters(reg, clock):
    inst = reg.register("orders", "h", 1)
    clock.t += 60
    assert reg.heartbeat(inst.id) is False
    assert reg.heartbeat("never-seen") is False
    again = reg.register("orders", "h", 1, instance_id=inst.id)      # same id comes back
    assert again.id == inst.id and len(reg.discover("orders")) == 1


def test_sweep_only_removes_dead_ones(reg, clock):
    live, dead = reg.register("s", "h", 1), reg.register("s", "h", 2)
    clock.t += 10; reg.heartbeat(live.id)
    clock.t += 10
    assert reg.sweep() == [dead.id]
    assert [i.id for i in reg.discover("s")] == [live.id]


def test_reregistering_same_id_is_idempotent_and_cross_service_reuse_is_rejected(reg):
    reg.register("a", "h", 1, instance_id="x"); reg.register("a", "h", 1, instance_id="x")
    assert len(reg.discover("a")) == 1
    with pytest.raises(ValueError):
        reg.register("b", "h", 1, instance_id="x")


def test_deregister(reg):
    i = reg.register("a", "h", 1)
    assert reg.deregister(i.id) and not reg.deregister(i.id)
    assert reg.discover("a") == []


def test_ttl_must_be_positive():
    with pytest.raises(ValueError):
        Registry(ttl=0)


# ---------- HTTP ----------
def test_http_flow_and_validation():
    with TestClient(create_app(ttl=5, sweep_interval=60)) as c:
        r = c.post("/register", json={"service": "orders", "host": "127.0.0.1", "port": 8001})
        assert r.status_code == 201
        iid = r.json()["instance_id"]
        assert c.post(f"/heartbeat/{iid}").status_code == 200
        assert c.post("/heartbeat/ghost").status_code == 404
        assert c.get("/discover/orders").json()["instances"][0]["instance_id"] == iid
        assert c.get("/services").json() == {"orders": 1}
        assert c.delete(f"/deregister/{iid}").status_code == 200
        assert c.get("/discover/orders").json()["instances"] == []
        for bad in ({"service": "", "host": "h", "port": 1}, {"service": "s", "host": "h", "port": 0},
                    {"service": "s", "host": "h", "port": 70000}, {"service": "s", "host": "http://evil/x", "port": 1},
                    {"service": "s", "host": "h", "port": 1, "extra": 1}, {"service": "../x", "host": "h", "port": 1}):
            assert c.post("/register", json=bad).status_code == 422, bad


def test_background_sweeper_purges_dead_instances_nobody_queries():
    with TestClient(create_app(ttl=0.2, sweep_interval=0.05)) as c:
        c.post("/register", json={"service": "orders", "host": "h", "port": 1})
        assert c.app.state.registry._services                      # present
        deadline = time.time() + 3
        while c.app.state.registry._services and time.time() < deadline:
            time.sleep(0.05)
        assert c.app.state.registry._services == {}                # purged without any discover() call


# ---------- client-side round robin ----------
class FakeNet:
    """Fake transport: serves /discover from `instances`; instance URLs answer unless listed in `down`."""
    def __init__(self, instances): self.instances, self.down, self.calls, self.discover_calls = instances, set(), [], 0
    def get(self, url, timeout):
        if "/discover/" in url:
            self.discover_calls += 1
            return {"instances": list(self.instances)}
        self.calls.append(url)
        if any(f":{p}" in url for p in self.down):
            raise ConnectionError("refused")
        return {"url": url}


def inst(i): return {"instance_id": f"i{i}", "host": "h", "port": 9000 + i}


def test_round_robin_rotates_evenly():
    net = FakeNet([inst(1), inst(2), inst(3)])
    c = DiscoveryClient("http://reg", "svc", transport=net)
    hit = [c.call("/hello")["url"] for _ in range(9)]
    assert [h.split(":")[-1].split("/")[0] for h in hit] == ["9001", "9002", "9003"] * 3


def test_client_caches_discovery_and_refreshes_after_interval():
    clock = Clock(); net = FakeNet([inst(1)])
    c = DiscoveryClient("http://reg", "svc", transport=net, refresh_interval=2, clock=clock)
    for _ in range(5): c.call()
    assert net.discover_calls == 1
    clock.t += 3; c.call()
    assert net.discover_calls == 2


def test_failed_instance_is_skipped_within_the_same_call_and_requeried_after():
    net = FakeNet([inst(1), inst(2), inst(3)]); net.down = {9002}
    c = DiscoveryClient("http://reg", "svc", transport=net)
    results = [c.call("/x")["url"] for _ in range(6)]
    assert all("9002" not in u for u in results)                     # never returned a failure to the caller
    assert net.discover_calls >= 2                                   # registry re-asked after the failure


def test_all_instances_down_and_no_instances_raise():
    net = FakeNet([inst(1), inst(2)]); net.down = {9001, 9002}
    with pytest.raises(NoInstances):
        DiscoveryClient("http://reg", "svc", transport=net).call()
    with pytest.raises(NoInstances):
        DiscoveryClient("http://reg", "svc", transport=FakeNet([])).call()


def test_registry_outage_keeps_serving_from_last_known_list():
    clock = Clock(); net = FakeNet([inst(1)])
    c = DiscoveryClient("http://reg", "svc", transport=net, refresh_interval=1, clock=clock)
    c.call()
    real_get = net.get
    def flaky(url, timeout):
        if "/discover/" in url: raise ConnectionError("registry down")
        return real_get(url, timeout)
    net.get = flaky; clock.t += 5
    assert "9001" in c.call()["url"]                                 # graceful degradation, not an outage
    cold = DiscoveryClient("http://reg", "svc", transport=net)
    with pytest.raises(NoInstances):
        cold.call()                                                  # nothing cached AND registry down
