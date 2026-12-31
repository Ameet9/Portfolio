import asyncio
import time

import httpx
import pytest

from fanout import Dependency, aggregate
from services import create_bff, create_service, http_dependency


def sleeper(delay, result="ok", exc=None, log=None):
    async def call(uid):
        if log is not None: log.append(("start", uid))
        try:
            await asyncio.sleep(delay)
        except asyncio.CancelledError:
            if log is not None: log.append(("cancelled", uid))
            raise
        if exc: raise exc
        return {"v": result, "uid": uid}
    return call


async def test_calls_run_concurrently_total_is_max_not_sum():
    deps = {n: Dependency(n, sleeper(0.1)) for n in "abc"}
    r = await aggregate(deps, "u1")
    assert r["elapsed_ms"] < 200 and not r["degraded"]                       # ~100 ms, sum would be 300
    seq = await aggregate({n: Dependency(n, sleeper(0.1)) for n in "abc"}, "u1", concurrent=False)
    assert seq["elapsed_ms"] >= 290


async def test_sections_keep_order_and_pass_user_id_through():
    deps = {"x": Dependency("x", sleeper(0.03)), "y": Dependency("y", sleeper(0.0)), "z": Dependency("z", sleeper(0.01))}
    r = await aggregate(deps, "alice")
    assert list(r["sections"]) == ["x", "y", "z"] and all(s["data"]["uid"] == "alice" for s in r["sections"].values())


async def test_per_call_timeout_degrades_only_the_slow_dependency_and_bounds_total_latency():
    deps = {"fast": Dependency("fast", sleeper(0.01), timeout=0.2), "slow": Dependency("slow", sleeper(5), timeout=0.05),
            "mid": Dependency("mid", sleeper(0.1), timeout=0.2)}
    r = await aggregate(deps, "u")
    assert r["sections"]["slow"] == {"data": None, "degraded": True, "reason": "timeout"}
    assert not r["sections"]["fast"]["degraded"] and not r["sections"]["mid"]["degraded"]     # slow one did not starve the others' budget
    assert r["degraded"] is True and r["elapsed_ms"] < 250


async def test_timeout_cancels_the_downstream_call():
    log = []
    await aggregate({"s": Dependency("s", sleeper(5, log=log), timeout=0.03)}, "u")
    assert log == [("start", "u"), ("cancelled", "u")]


async def test_exceptions_are_isolated_and_named():
    deps = {"ok": Dependency("ok", sleeper(0)), "boom": Dependency("boom", sleeper(0, exc=ValueError("x"))),
            "http": Dependency("http", sleeper(0, exc=httpx.ConnectError("refused")))}
    r = await aggregate(deps, "u")
    assert r["sections"]["boom"]["reason"] == "error:ValueError" and r["sections"]["http"]["reason"] == "error:ConnectError"
    assert not r["sections"]["ok"]["degraded"]


async def test_all_dependencies_down_still_returns_a_well_formed_page():
    deps = {n: Dependency(n, sleeper(0, exc=RuntimeError())) for n in "ab"}
    r = await aggregate(deps, "u")
    assert r["degraded"] and all(s["data"] is None for s in r["sections"].values())


async def test_no_dependencies_is_an_empty_ok_response():
    r = await aggregate({}, "u")
    assert r["sections"] == {} and r["degraded"] is False


async def test_cancelling_the_request_cancels_in_flight_calls():
    log = []
    deps = {n: Dependency(n, sleeper(5, log=log), timeout=10) for n in "ab"}
    t = asyncio.create_task(aggregate(deps, "u")); await asyncio.sleep(0.02)
    t.cancel()
    with pytest.raises(asyncio.CancelledError): await t
    assert sum(1 for e in log if e[0] == "cancelled") == 2


# ------------------------------------------------------------------ bulkhead
async def test_bulkhead_sheds_excess_calls_to_one_dependency_without_touching_others():
    slow = Dependency("slow", sleeper(0.1), timeout=1, max_concurrent=2)
    other = Dependency("other", sleeper(0.01))
    rs = await asyncio.gather(*(aggregate({"slow": slow, "other": other}, f"u{i}") for i in range(5)))
    reasons = [r["sections"]["slow"].get("reason") for r in rs]
    assert reasons.count(None) == 2 and reasons.count("bulkhead") == 3
    assert all(not r["sections"]["other"]["degraded"] for r in rs)           # blast radius contained


async def test_bulkhead_slots_are_released_after_success_timeout_and_error():
    d_ok = Dependency("ok", sleeper(0), max_concurrent=1)
    d_to = Dependency("to", sleeper(5), timeout=0.02, max_concurrent=1)
    d_er = Dependency("er", sleeper(0, exc=KeyError()), max_concurrent=1)
    for _ in range(3):
        for d in (d_ok, d_to, d_er):
            r = (await aggregate({"d": d}, "u"))["sections"]["d"]
            assert r.get("reason") != "bulkhead"


async def test_bulkhead_queue_wait_lets_a_request_wait_for_a_slot():
    dep = Dependency("d", sleeper(0.05), timeout=1, max_concurrent=1, queue_wait=0.5)
    rs = await asyncio.gather(*(aggregate({"d": dep}, f"u{i}") for i in range(3)))
    assert all(not r["sections"]["d"]["degraded"] for r in rs)               # served one after another within the wait budget


async def test_bulkhead_queue_wait_expires_into_shed():
    dep = Dependency("d", sleeper(0.3), timeout=1, max_concurrent=1, queue_wait=0.05)
    rs = await asyncio.gather(aggregate({"d": dep}, "a"), aggregate({"d": dep}, "b"))
    assert sorted(r["sections"]["d"].get("reason", "ok") for r in rs) == ["bulkhead", "ok"]


def test_dependency_validation():
    for kw in ({"timeout": 0}, {"timeout": -1}, {"max_concurrent": 0}, {"queue_wait": -1}):
        with pytest.raises(ValueError):
            Dependency("d", sleeper(0), **kw)


# ------------------------------------------------------------------ HTTP: real FastAPI apps wired in-process
def stack(slow_users=(), fail_orders=False, timeout=0.3, concurrent=True):
    users = create_service("users", 0.05)
    orders = create_service("orders", 0.1, fail=lambda u: fail_orders)
    recs = create_service("recommendations", lambda u: 2.0 if u in slow_users else 0.05)
    clients = {n: httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://svc") for n, a in
               (("users", users), ("orders", orders), ("recommendations", recs))}
    deps = {n: http_dependency(n, c, timeout=timeout) for n, c in clients.items()}
    bff = create_bff(deps, concurrent=concurrent)
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=bff), base_url="http://bff"), (users, orders, recs), clients


async def test_http_dashboard_happy_path():
    c, (users, orders, recs), _ = stack()
    r = (await c.get("/dashboard/u1")).json()
    assert r["degraded"] is False and set(r["sections"]) == {"users", "orders", "recommendations"}
    assert r["sections"]["orders"]["data"] == {"service": "orders", "user_id": "u1"}
    assert users.state.calls == orders.state.calls == recs.state.calls == 1


async def test_http_slow_service_degrades_only_its_section_and_response_is_still_200():
    c, _, _ = stack(slow_users=("u3",))
    resp = await c.get("/dashboard/u3"); r = resp.json()
    assert resp.status_code == 200 and r["sections"]["recommendations"]["reason"] == "timeout"
    assert r["sections"]["users"]["degraded"] is False and r["elapsed_ms"] < 600


async def test_http_downstream_503_becomes_a_degraded_section():
    c, _, _ = stack(fail_orders=True)
    r = (await c.get("/dashboard/u1")).json()
    assert r["sections"]["orders"] == {"data": None, "degraded": True, "reason": "error:HTTPStatusError"} and r["degraded"]


async def test_http_concurrent_is_faster_than_sequential():
    cc, _, _ = stack(concurrent=True); cs, _, _ = stack(concurrent=False)
    t = (await cc.get("/dashboard/u1")).json()["elapsed_ms"]; s = (await cs.get("/dashboard/u1")).json()["elapsed_ms"]
    assert s > t * 1.8 and s >= 190                                           # ~200 ms (sum) vs ~100 ms (max)


async def test_http_rejects_bad_user_ids_before_calling_downstream():
    c, (users, orders, recs), _ = stack()
    for bad in ("a b", "x" * 65, "a;b", "a%2Fb"):
        assert (await c.get(f"/dashboard/{bad}")).status_code in (400, 404)
    assert users.state.calls == 0
