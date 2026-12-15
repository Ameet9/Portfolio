import json
import os

import httpx
import pytest
from fastapi.testclient import TestClient

from legacy import create_legacy
from orders_v2 import create_orders_v2
from proxy import BREAKER_COOLDOWN, ConfigSource, create_proxy, pick_backend, validate_config
from shared_db import Db
from users_v2 import create_users_v2


def asgi(app, name): return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=f"http://{name}")


@pytest.fixture
def stack(tmp_path):
    db = Db(str(tmp_path / "legacy.db"))
    cfg = {"cfg": {"default": "legacy"}}
    clients = {"users": asgi(create_users_v2(db), "users"), "orders": asgi(create_orders_v2(db), "orders")}
    clock = {"t": 0.0}
    proxy = create_proxy(lambda: cfg["cfg"], asgi(create_legacy(db), "legacy"), clients, clock=lambda: clock["t"])
    return TestClient(proxy), cfg, clock, db, clients


def served(r): return r.headers["x-served-by"]


# ---------- routing decisions ----------
def test_pick_backend_modes():
    assert pick_backend(None, "x", "k") == "legacy"
    assert pick_backend({"mode": "new", "percent": 0}, "x", "k") == "new"
    assert pick_backend({"mode": "shadow", "percent": 0}, "x", "k") == "shadow"
    assert pick_backend({"mode": "canary", "percent": 0}, "x", "k") == "legacy"
    assert pick_backend({"mode": "canary", "percent": 100}, "x", "k") == "new"


def test_canary_is_sticky_per_key_and_close_to_the_percentage():
    rule = {"mode": "canary", "percent": 30}
    assert len({pick_backend(rule, "users", "user-7") for _ in range(50)}) == 1          # same key, same answer
    hits = sum(pick_backend(rule, "users", f"user-{i}") == "new" for i in range(5000)) / 5000
    assert 0.27 < hits < 0.33


def test_canary_buckets_differ_per_resource():
    rule = {"mode": "canary", "percent": 50}
    assert any(pick_backend(rule, "users", f"k{i}") != pick_backend(rule, "orders", f"k{i}") for i in range(50))


# ---------- the facade ----------
def test_same_url_different_backend_by_config(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "legacy", "percent": 0}}
    r = c.get("/users/1"); assert served(r) == "legacy" and r.json()["name"] == "Asha Rao"
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}}
    r2 = c.get("/users/1"); assert served(r2) == "new" and r2.json() == r.json()        # same contract on success


def test_unlisted_and_unmigrated_resources_go_to_legacy(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}}
    assert served(c.get("/products")) == "legacy" and c.get("/products").json()[0]["name"] == "Keyboard"
    assert served(c.get("/orders")) == "legacy"


def test_strangling_a_second_endpoint_needs_only_config(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}, "orders": {"mode": "new", "percent": 0}}
    assert served(c.get("/orders/1")) == "new" and served(c.get("/users")) == "new" and served(c.get("/products")) == "legacy"


def test_new_service_fixes_legacy_misbehaviour(stack):
    c, cfg, *_ = stack
    legacy = c.get("/users/999"); assert legacy.status_code == 200 and "error" in legacy.json()      # quirk
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}}
    assert c.get("/users/999").status_code == 404
    assert c.post("/users", json={"name": "X", "email": "not-an-email"}).status_code == 422
    assert c.post("/users", json={"name": "Dup", "email": "ASHA@example.com"}).status_code == 409


def test_shared_database_keeps_both_sides_consistent(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}}
    new_id = c.post("/users", json={"name": "Zed", "email": "zed@example.com"}).json()["id"]
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "legacy", "percent": 0}}              # roll back
    assert c.get(f"/users/{new_id}").json()["email"] == "zed@example.com"                    # legacy sees it


def test_rollback_is_just_a_config_edit(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "orders": {"mode": "new", "percent": 0}}
    assert served(c.get("/orders")) == "new"
    cfg["cfg"] = {"default": "legacy", "orders": {"mode": "legacy", "percent": 0}}
    assert served(c.get("/orders")) == "legacy"


# ---------- failure handling ----------
def broken(stack, handler):
    c, cfg, clock, db, clients = stack
    clients["users"] = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://users")
    proxy = create_proxy(lambda: cfg["cfg"], asgi(create_legacy(db), "legacy"), clients, clock=lambda: clock["t"])
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}}
    return TestClient(proxy), proxy, clock


def refuse(request): raise httpx.ConnectError("refused")
def boom(request): return httpx.Response(500, json={"detail": "oops"})
def hang(request): raise httpx.ReadTimeout("slow")


def test_get_falls_back_to_legacy_when_new_is_down_or_5xx(stack):
    for handler in (refuse, boom, hang):
        c, *_ = broken(stack, handler)
        r = c.get("/users/1")
        assert r.status_code == 200 and served(r) == "legacy" and r.headers["x-route-reason"] == "fallback"


def test_write_is_retried_on_legacy_only_if_it_never_reached_new(stack):
    c, *_ = broken(stack, refuse)
    r = c.post("/users", json={"name": "A", "email": "a@x.io"})
    assert served(r) == "legacy"                                       # connect refused: nothing was sent, safe
    for handler in (boom, hang):
        c, *_ = broken(stack, handler)
        r = c.post("/users", json={"name": "B", "email": "b@x.io"})
        assert r.status_code == 502 and r.headers["x-route-reason"] == "no-retry-for-writes"   # unknown outcome: never double-write


def test_4xx_from_new_is_a_real_answer_not_a_failure(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "new", "percent": 0}}
    for _ in range(6):
        assert c.get("/users/999").status_code == 404
    assert c.get("/_proxy/config").json()["breakers_open"] == []


def test_circuit_breaker_opens_then_recovers(stack):
    calls = {"n": 0}
    def counting(request): calls["n"] += 1; raise httpx.ConnectError("down")
    c, proxy, clock = broken(stack, counting)
    for _ in range(3): c.get("/users/1")
    before = calls["n"]
    r = c.get("/users/1")
    assert r.headers["x-route-reason"] == "breaker-open" and calls["n"] == before        # not even attempted
    assert c.get("/_proxy/config").json()["breakers_open"] == ["users"]
    clock["t"] += BREAKER_COOLDOWN + 1
    c.get("/users/1")
    assert calls["n"] == before + 1                                                      # half-open probe went through


# ---------- shadow mode ----------
def _eventually(fn, timeout=3.0):
    import time
    end = time.time() + timeout
    while True:
        try:
            return fn()
        except AssertionError:
            if time.time() > end: raise
            time.sleep(0.02)


def test_shadow_serves_legacy_and_records_differences(stack):
    c, cfg, *_ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "shadow", "percent": 0}}
    with c:                                                    # keep one event loop alive so background compares can finish
        assert served(c.get("/users/1")) == "legacy"
        c.get("/users/999")                                    # legacy: 200 + error body, new: 404
        def check():
            diffs = c.get("/_proxy/diffs").json()
            assert [d["path"] for d in diffs] == ["/users/999"]     # the identical response is not noise
            return diffs
        d = _eventually(check)
    assert d[0]["legacy"][0] == 200 and d[0]["new"][0] == 404


def test_shadow_never_replays_writes(stack):
    c, cfg, _, db, _ = stack
    cfg["cfg"] = {"default": "legacy", "users": {"mode": "shadow", "percent": 0}}
    with c:
        c.post("/users", json={"name": "Once", "email": "once@x.io"})
        c.get("/users/1")
        _eventually(lambda: c.get("/_proxy/diffs").json() is not None)
        asyncio_sleep = __import__("time").sleep; asyncio_sleep(0.2)
    assert db.conn.execute("SELECT COUNT(*) FROM users WHERE email='once@x.io'").fetchone()[0] == 1


# ---------- config handling ----------
def test_config_validation():
    assert validate_config({"users": {"mode": "canary", "percent": 25}})["users"]["percent"] == 25
    for bad in ([], {"users": "new"}, {"users": {"mode": "bogus"}}, {"users": {"mode": "canary", "percent": 101}},
                {"users": {"mode": "canary", "percent": "5"}}, {"default": "new"}, {"bad name": {"mode": "new"}}):
        with pytest.raises(ValueError):
            validate_config(bad)


def test_config_file_hot_reload_and_bad_edit_keeps_last_good(tmp_path):
    p = tmp_path / "routes.json"
    p.write_text(json.dumps({"users": {"mode": "new"}}))
    src = ConfigSource(str(p))
    assert src.get()["users"]["mode"] == "new" and src.last_error is None
    p.write_text("{ not json"); os.utime(p, ns=(1, 2_000_000_000))
    assert src.get()["users"]["mode"] == "new" and "JSONDecodeError" in src.last_error      # still routing
    p.write_text(json.dumps({"users": {"mode": "legacy"}})); os.utime(p, ns=(1, 3_000_000_000))
    assert src.get()["users"]["mode"] == "legacy" and src.last_error is None
    assert ConfigSource(str(tmp_path / "missing.json")).get() == {"default": "legacy"}
