import math

import pytest
from fastapi.testclient import TestClient

from app import create_app
from cache import FlagCache
from evaluator import Flag, bucket, evaluate
from store import FlagStore

TOKEN = "t" * 24
H = {"X-Admin-Token": TOKEN}


# ---------- pure evaluation ----------
def test_decision_order():
    f = Flag("f", enabled=True, rollout_percentage=0, user_allowlist=("vip",))
    assert evaluate(None, "u") == (False, "not_found")
    assert evaluate(Flag("f", enabled=False, rollout_percentage=100, user_allowlist=("vip",)), "vip") == (False, "disabled")
    assert evaluate(f, "vip") == (True, "allowlist")                       # allowlist beats a 0% rollout
    assert evaluate(f, "other") == (False, "rollout_excluded")
    assert evaluate(Flag("f", True, 100), "anyone") == (True, "rollout")
    assert evaluate(Flag("f", True, 100, ("vip",), killed=True), "vip") == (False, "killed")   # kill beats allowlist


def test_same_user_same_answer_every_time():
    f = Flag("new-checkout", True, 30)
    for uid in ("u1", "u2", "someone@example.com", "12345"):
        assert len({evaluate(f, uid) for _ in range(200)}) == 1


def test_bucket_range_and_separator_prevents_concatenation_collisions():
    assert all(0 <= bucket("f", f"u{i}") < 100 for i in range(1000))
    assert bucket("a", "bc") != bucket("ab", "c") or bucket("a1", "23") != bucket("a12", "3")


def test_rollout_is_monotonic_raising_the_percentage_never_removes_a_user():
    users = [f"user-{i}" for i in range(3000)]
    on = {pct: {u for u in users if evaluate(Flag("f", True, pct), u)[0]} for pct in (0, 10, 30, 31, 60, 100)}
    assert on[0] == set() and on[100] == set(users)
    for lo, hi in ((0, 10), (10, 30), (30, 31), (31, 60), (60, 100)):
        assert on[lo] <= on[hi]


def test_distribution_is_close_to_the_requested_percentage():
    users = [f"user-{i}" for i in range(20_000)]
    for pct in (1, 10, 30, 50, 90):
        frac = sum(evaluate(Flag("f", True, pct), u)[0] for u in users) / len(users)
        sd = math.sqrt(pct / 100 * (1 - pct / 100) / len(users))
        assert abs(frac - pct / 100) < 5 * sd, (pct, frac)                 # within 5 binomial standard deviations


def test_flags_are_bucketed_independently():
    users = [f"user-{i}" for i in range(20_000)]
    a = {u for u in users if evaluate(Flag("flag-a", True, 30), u)[0]}
    b = {u for u in users if evaluate(Flag("flag-b", True, 30), u)[0]}
    overlap = len(a & b) / len(users)
    assert abs(overlap - 0.09) < 0.01                                      # independent: 0.3 * 0.3, not 0.3


# ---------- cache ----------
class Clock:
    t = 0.0
    def __call__(self): return self.t


def test_cache_hits_within_ttl_and_reloads_after():
    clock, calls = Clock(), []
    def load(k): calls.append(k); return Flag(k, True, 50)
    c = FlagCache(load, ttl=5, clock=clock)
    for _ in range(100): c.get("f")
    assert len(calls) == 1 and c.hits == 99
    clock.t += 5.01; c.get("f")
    assert len(calls) == 2


def test_cache_remembers_misses_so_unknown_keys_cannot_hammer_the_db():
    calls = []
    c = FlagCache(lambda k: calls.append(k), ttl=5, clock=Clock())
    for _ in range(50): assert c.get("nope") is None
    assert len(calls) == 1


def test_stale_if_error_and_safe_default():
    clock, state = Clock(), {"down": False}
    def load(k):
        if state["down"]: raise ConnectionError("db down")
        return Flag(k, True, 100)
    c = FlagCache(load, ttl=5, clock=clock)
    assert c.get("f").enabled
    state["down"] = True; clock.t += 60
    assert c.get("f").enabled and c.stale_served == 1                      # serves the last known value
    assert c.get("never-seen") is None                                     # unknown + db down => off (safe default)


def test_cache_is_bounded():
    c = FlagCache(lambda k: Flag(k), ttl=5, clock=Clock(), max_entries=10)
    for i in range(100): c.get(f"f{i}")
    assert len(c._data) <= 10


# ---------- HTTP ----------
@pytest.fixture
def client():
    return TestClient(create_app(store=FlagStore(), admin_token=TOKEN, cache_ttl=60))


def test_refuses_to_start_without_a_strong_admin_token(monkeypatch):
    monkeypatch.delenv("FLAGFORGE_ADMIN_TOKEN", raising=False)
    with pytest.raises(RuntimeError):
        create_app(store=FlagStore())
    with pytest.raises(RuntimeError):
        create_app(store=FlagStore(), admin_token="short")


def test_control_plane_requires_the_token_but_evaluate_does_not(client):
    assert client.get("/flags").status_code == 401
    assert client.post("/flags", json={"key": "x"}).status_code == 401
    assert client.get("/flags", headers={"X-Admin-Token": "wrong" * 5}).status_code == 401
    assert client.get("/evaluate/x", params={"user_id": "u"}).json()["reason"] == "not_found"


def test_crud_and_evaluate_flow(client):
    r = client.post("/flags", headers=H, json={"key": "new-checkout", "enabled": True, "rollout_percentage": 100})
    assert r.status_code == 201 and r.json()["version"] == 1
    assert client.post("/flags", headers=H, json={"key": "new-checkout"}).status_code == 409
    assert client.get("/evaluate/new-checkout", params={"user_id": "u1"}).json()["enabled"] is True
    client.patch("/flags/new-checkout", headers=H, json={"rollout_percentage": 0, "user_allowlist": ["u2"]})
    assert client.get("/evaluate/new-checkout", params={"user_id": "u1"}).json()["enabled"] is False   # cache invalidated on edit
    assert client.get("/evaluate/new-checkout", params={"user_id": "u2"}).json()["reason"] == "allowlist"
    assert [f["key"] for f in client.get("/flags", headers=H).json()] == ["new-checkout"]
    assert client.get("/flags/new-checkout", headers=H).json()["version"] == 2
    assert client.patch("/flags/missing", headers=H, json={"enabled": True}).status_code == 404


def test_created_flag_is_visible_immediately_despite_a_cached_not_found(client):
    assert client.get("/evaluate/launch", params={"user_id": "u"}).json()["reason"] == "not_found"   # now cached
    client.post("/flags", headers=H, json={"key": "launch", "enabled": True, "rollout_percentage": 100})
    assert client.get("/evaluate/launch", params={"user_id": "u"}).json()["enabled"] is True


def test_kill_switch_takes_effect_on_the_next_request_despite_a_long_ttl(client):
    client.post("/flags", headers=H, json={"key": "risky", "enabled": True, "rollout_percentage": 100, "user_allowlist": ["vip"]})
    assert client.get("/evaluate/risky", params={"user_id": "vip"}).json()["enabled"] is True        # cached for 60 s
    assert client.post("/flags/risky/kill", headers=H).json()["killed"] is True
    for u in ("vip", "anyone"):
        assert client.get("/evaluate/risky", params={"user_id": u}).json() == {"flag": "risky", "user_id": u, "enabled": False, "reason": "killed"}
    client.post("/flags/risky/revive", headers=H)
    assert client.get("/evaluate/risky", params={"user_id": "anyone"}).json()["enabled"] is True
    assert client.post("/flags/ghost/kill", headers=H).status_code == 404


@pytest.mark.parametrize("bad", [
    {"key": "UPPER"}, {"key": ""}, {"key": "has space"}, {"key": "../x"}, {"key": "a" * 65},
    {"key": "ok", "rollout_percentage": 101}, {"key": "ok", "rollout_percentage": -1}, {"key": "ok", "rollout_percentage": 5.5},
    {"key": "ok", "user_allowlist": ["bad id"]}, {"key": "ok", "user_allowlist": "u1"}, {"key": "ok", "extra": 1},
])
def test_flag_validation(client, bad):
    assert client.post("/flags", headers=H, json=bad).status_code == 422


def test_evaluate_input_validation(client):
    assert client.get("/evaluate/ok").status_code == 422                                        # user_id required
    assert client.get("/evaluate/ok", params={"user_id": ""}).status_code == 422
    assert client.get("/evaluate/ok", params={"user_id": "x" * 129}).status_code == 422
    assert client.get("/evaluate/BAD KEY", params={"user_id": "u"}).status_code == 422


def test_sql_injection_attempts_are_inert(client):
    client.post("/flags", headers=H, json={"key": "safe", "enabled": True, "rollout_percentage": 100})
    assert client.get("/evaluate/safe", params={"user_id": "x' OR '1'='1"}).status_code == 422   # rejected by the pattern
    assert client.get("/flags/safe'--", headers=H).status_code == 422
    assert client.get("/flags", headers=H).json()[0]["key"] == "safe"


def test_hot_path_hits_the_database_once_per_ttl_not_once_per_request(client):
    client.post("/flags", headers=H, json={"key": "hot", "enabled": True, "rollout_percentage": 30})
    store = client.app.state.store
    before = store.reads
    for i in range(500):
        client.get("/evaluate/hot", params={"user_id": f"u{i % 50}"})
    assert store.reads - before == 1
