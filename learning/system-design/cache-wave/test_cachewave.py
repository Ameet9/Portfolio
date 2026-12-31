import json
import threading
import time

import pytest
import redis
from fastapi.testclient import TestClient

from app import create_app
from cachewave import CHANNEL, CacheNode, ProductDb


class Clock:
    def __init__(self): self.t = 100.0
    def __call__(self): return self.t


class FakeRedis:
    def __init__(self): self.published = []
    def publish(self, ch, msg): self.published.append((ch, msg)); return 1


def rclient(srv):
    return redis.Redis(host="127.0.0.1", port=srv.port, socket_timeout=3)


def wait_until(fn, timeout=3.0):
    end = time.time() + timeout
    while time.time() < end:
        if fn(): return True
        time.sleep(0.01)
    return False


@pytest.fixture
def db(tmp_path):
    d = ProductDb(str(tmp_path / "p.db")); d.seed(50); return d


# ------------------------------------------------------------------ single-node behaviour
def test_miss_then_hit_and_ttl_backstop(db):
    clk = Clock(); n = CacheNode("A", db, FakeRedis(), ttl=10, clock=clk)
    assert n.get(1)[1] == "MISS" and n.get(1)[1] == "HIT"
    clk.t += 9.9; assert n.get(1)[1] == "HIT"
    clk.t += 0.2; assert n.get(1)[1] == "MISS"                              # TTL expired: bounded staleness even if no message ever arrives
    assert (n.stats.hits, n.stats.misses) == (2, 2)


def test_unknown_product_is_none_and_not_cached(db):
    n = CacheNode("A", db, FakeRedis())
    assert n.get(999) == (None, "MISS") and n.cached_ids() == set()


def test_ttl_validation(db):
    with pytest.raises(ValueError): CacheNode("A", db, FakeRedis(), ttl=0)


def test_update_drops_own_entry_bumps_version_and_publishes_once(db):
    fr = FakeRedis(); n = CacheNode("A", db, fr)
    n.get(3); v = n.update_price(3, 99.5)
    assert v["price"] == 99.5 and v["version"] == 2 and 3 not in n.cached_ids()
    assert len(fr.published) == 1 and fr.published[0][0] == CHANNEL
    assert json.loads(fr.published[0][1]) == {"product_id": 3, "version": 2, "origin": "A"}
    assert n.get(3)[0]["price"] == 99.5
    assert n.update_price(12345, 1.0) is None and len(fr.published) == 1     # nothing published for a missing product


# ------------------------------------------------------------------ message handling
def test_handle_message_drops_entry_and_ignores_own_origin(db):
    n = CacheNode("B", db, FakeRedis()); n.get(1); n.get(2)
    assert n.handle_message(json.dumps({"product_id": 1, "version": 2, "origin": "A"})) is True
    assert n.cached_ids() == {2}
    assert n.handle_message(json.dumps({"product_id": 2, "version": 2, "origin": "B"})) is False and 2 in n.cached_ids()


@pytest.mark.parametrize("bad", [b"not json", b"{}", b'{"product_id": "x", "version": 1, "origin": "A"}', b'{"product_id": 1}',
                                 b'{"product_id": true, "version": 1, "origin": "A"}', b'{"product_id": -1, "version": 1, "origin": "A"}',
                                 b"[1,2,3]", b"null", b'{"product_id": 1, "version": null, "origin": "A"}'])
def test_malformed_messages_are_counted_and_ignored(db, bad):
    n = CacheNode("B", db, FakeRedis()); n.get(1)
    assert n.handle_message(bad) is False and n.stats.bad_messages == 1 and n.cached_ids() == {1}


class PausingDb(ProductDb):
    """Reads the row, then blocks BEFORE returning: the value is stale by the time the caller sees it (the race window)."""
    def __init__(self, *a, **k):
        super().__init__(*a, **k); self.gate = threading.Event(); self.gate.set(); self.reading = threading.Event()
    def read(self, pid):
        row = super().read(pid)
        if not self.gate.is_set():
            self.reading.set(); self.gate.wait(5)
        return row


def test_stale_fill_race_is_refused_by_version_stamps(tmp_path):
    db = PausingDb(str(tmp_path / "r.db")); db.seed(5)
    b = CacheNode("B", db, FakeRedis()); a = CacheNode("A", db, FakeRedis())
    db.gate.clear()
    out = {}
    t = threading.Thread(target=lambda: out.update(v=b.get(1))); t.start()
    assert db.reading.wait(3)                                              # B holds a version-1 row, not yet cached
    v = a.update_price(1, 77.0)                                            # A commits version 2 ...
    b.handle_message(json.dumps({"product_id": 1, "version": v["version"], "origin": "A"}))   # ... B processes the invalidation (nothing to delete)
    db.gate.set(); t.join(3)
    assert out["v"][0]["version"] == 1                                     # the in-flight caller still gets what it read
    assert 1 not in b.cached_ids() and b.stats.stale_fills_refused == 1     # but the stale row was NOT cached
    assert b.get(1)[0]["price"] == 77.0


def test_without_version_stamps_the_same_race_leaves_stale_data(tmp_path):
    """NEGATIVE CONTROL: simulate the naive design by never recording min_version; the stale row sticks until TTL."""
    db = PausingDb(str(tmp_path / "r2.db")); db.seed(5)
    b = CacheNode("B", db, FakeRedis()); a = CacheNode("A", db, FakeRedis())
    db.gate.clear()
    t = threading.Thread(target=lambda: b.get(1)); t.start(); assert db.reading.wait(3)
    a.update_price(1, 77.0)
    b._cache.pop(1, None)                                                  # naive handler: only deletes, remembers nothing
    db.gate.set(); t.join(3)
    assert b.cached_ids() == {1} and b.get(1)[0]["price"] != 77.0          # stale served from cache


# ------------------------------------------------------------------ two instances over a real Pub/Sub wire (MiniRedis)
def two_nodes(db, srv, ttl=30):
    a = CacheNode("A", db, rclient(srv), ttl=ttl).start(); b = CacheNode("B", db, rclient(srv), ttl=ttl).start()
    return a, b


def test_the_plans_scenario_end_to_end(db, redis_srv):
    a, b = two_nodes(db, redis_srv)
    try:
        assert a.get(42)[1] == "MISS" and b.get(42)[1] == "MISS"
        assert a.get(42)[1] == "HIT" and b.get(42)[1] == "HIT"
        a.update_price(42, 500.0)
        assert wait_until(lambda: 42 not in b.cached_ids())               # propagated across "processes" via Redis
        v, st = b.get(42); assert st == "MISS" and v["price"] == 500.0
        assert b.get(42)[1] == "HIT"                                       # the fresh row (== min version) IS cached again
        v, st = a.get(42); assert st == "MISS" and v["price"] == 500.0    # A dropped its own entry synchronously
        assert b.stats.invalidations_received == 1 and a.stats.invalidations_received == 0   # A ignored its own echo
        b.update_price(42, 600.0)
        assert wait_until(lambda: 42 not in a.cached_ids()) and a.get(42)[0]["price"] == 600.0
    finally:
        a.stop(); b.stop()


def test_only_the_changed_product_is_invalidated(db, redis_srv):
    a, b = two_nodes(db, redis_srv)
    try:
        for i in (1, 2, 3): b.get(i)
        a.update_price(2, 1.0)
        assert wait_until(lambda: 2 not in b.cached_ids()) and b.cached_ids() == {1, 3}
    finally:
        a.stop(); b.stop()


def test_negative_control_without_a_subscriber_b_serves_stale_data(db, redis_srv):
    a = CacheNode("A", db, rclient(redis_srv)).start(); b = CacheNode("B", db, rclient(redis_srv))   # B never subscribes
    try:
        b.get(7); a.update_price(7, 123.0); time.sleep(0.3)
        v, st = b.get(7); assert st == "HIT" and v["price"] != 123.0       # stale until TTL: exactly the bug pub/sub invalidation fixes
    finally:
        a.stop()


def test_subscriber_survives_garbage_on_the_channel(db, redis_srv):
    a, b = two_nodes(db, redis_srv)
    try:
        b.get(1)
        r = rclient(redis_srv); r.publish(CHANNEL, b"garbage"); r.publish(CHANNEL, b'{"product_id": 1}')
        assert wait_until(lambda: b.stats.bad_messages == 2)
        a.update_price(1, 5.0)
        assert wait_until(lambda: 1 not in b.cached_ids())                 # still alive and processing
    finally:
        a.stop(); b.stop()


def test_ttl_is_the_backstop_when_a_message_is_lost(db, redis_srv):
    clk = Clock()
    a = CacheNode("A", db, rclient(redis_srv)); b = CacheNode("B", db, rclient(redis_srv), ttl=5, clock=clk)
    b.get(9); a.update_price(9, 321.0)                                      # B is not listening: message lost
    assert b.get(9)[1] == "HIT"
    clk.t += 6
    v, st = b.get(9); assert st == "MISS" and v["price"] == 321.0


def test_redis_outage_resubscribes_and_flushes_the_local_cache(db):
    from conftest import RunningRedis
    srv = RunningRedis().start()
    a = CacheNode("A", db, rclient(srv)).start(); b = CacheNode("B", db, rclient(srv)).start()
    try:
        b.get(5); assert 5 in b.cached_ids()
        srv.stop()                                                          # outage: messages published now are gone forever
        time.sleep(0.6)                                                     # subscriber notices the dead socket
        srv = RunningRedis(srv.port).start()
        assert wait_until(lambda: b.stats.resubscribes >= 1, 8)
        assert b.cached_ids() == set()                                      # cache flushed on reconnect (we cannot know what we missed)
        a.update_price(6, 9.0); b.get(6)
        a.update_price(6, 10.0)
        assert wait_until(lambda: 6 not in b.cached_ids(), 5)               # the bus works again
    finally:
        a.stop(); b.stop(); srv.stop()


def test_stop_terminates_the_subscriber_thread(db, redis_srv):
    n = CacheNode("A", db, rclient(redis_srv)).start(); t = n._thread
    n.stop(); assert not t.is_alive()


# ------------------------------------------------------------------ HTTP face
def test_http_get_put_stats_validation_and_auth(db):
    fr = FakeRedis(); n = CacheNode("A", db, fr)
    c = TestClient(create_app(n, admin_token="s3cret"))
    assert c.get("/product/4").json()["cache"] == "MISS" and c.get("/product/4").json()["cache"] == "HIT"
    assert c.get("/product/999").status_code == 404 and c.get("/product/abc").status_code == 422
    assert c.put("/product/4", json={"price": 5}).status_code == 403
    assert c.put("/product/4", json={"price": 5}, headers={"X-Admin-Token": "bad"}).status_code == 403
    assert c.put("/product/4", json={"price": -1}, headers={"X-Admin-Token": "s3cret"}).status_code == 422
    assert c.put("/product/4", json={"price": 5}, headers={"X-Admin-Token": "s3cret"}).json()["product"]["version"] == 2
    assert c.put("/product/999", json={"price": 5}, headers={"X-Admin-Token": "s3cret"}).status_code == 404
    assert len(fr.published) == 1                                           # rejected writes published nothing
    s = c.get("/stats").json(); assert s["hits"] == 1 and s["invalidations_sent"] == 1


def test_sql_injection_in_path_is_just_a_422(db):
    c = TestClient(create_app(CacheNode("A", db, FakeRedis())))
    assert c.get("/product/1 OR 1=1").status_code == 422 and c.get("/product/1;DROP TABLE products").status_code == 422
    assert c.get("/product/1").status_code == 200
