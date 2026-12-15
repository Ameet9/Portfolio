import json
import threading
import time

import pytest

from app.cache import LOCK_TTL_S, ShieldedCache


class FakeKV:
    """Thread-safe in-memory stand-in implementing just the commands ShieldedCache uses."""

    def __init__(self):
        self.d, self.ttl, self.mu = {}, {}, threading.Lock()

    def get(self, k):
        with self.mu:
            return self.d.get(k)

    def set(self, k, v, nx=False, ex=None):
        with self.mu:
            if nx and k in self.d:
                return None
            self.d[k], self.ttl[k] = v, ex
            return True

    def delete(self, k):
        with self.mu:
            self.ttl.pop(k, None)
            return int(self.d.pop(k, None) is not None)

    def eval(self, script, numkeys, key, token):
        with self.mu:
            if self.d.get(key) == token:
                del self.d[key]
                return 1
            return 0


def concurrent_loads(cache, n=20, delay=0.2):
    calls, results = [], []

    def loader():
        calls.append(1)
        time.sleep(delay)
        return {"v": 42}

    ts = [threading.Thread(target=lambda: results.append(cache.get_or_load("k", loader))) for _ in range(n)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    return len(calls), results


def test_stampede_without_protection_hits_db_many_times():
    calls, _ = concurrent_loads(ShieldedCache(FakeKV(), protect=False))
    assert calls > 5


def test_protection_coalesces_to_one_db_call_and_everyone_gets_value():
    calls, results = concurrent_loads(ShieldedCache(FakeKV()))
    assert calls == 1
    assert results == [{"v": 42}] * 20


def test_cache_hit_skips_loader():
    kv = FakeKV()
    kv.set("k", json.dumps({"v": 1}))
    assert ShieldedCache(kv).get_or_load("k", lambda: pytest.fail("loader called")) == {"v": 1}


def test_ttl_has_jitter_within_bounds():
    kv = FakeKV()
    c = ShieldedCache(kv, ttl=60, jitter=10)
    ttls = set()
    for i in range(60):
        c.get_or_load(f"k{i}", lambda: 1)
        ttls.add(kv.ttl[f"k{i}"])
    assert min(ttls) >= 60 and max(ttls) <= 70 and len(ttls) > 1


def test_lock_released_after_load_and_even_if_loader_raises():
    kv = FakeKV()
    c = ShieldedCache(kv)
    with pytest.raises(RuntimeError):
        c.get_or_load("k", lambda: (_ for _ in ()).throw(RuntimeError("db down")))
    assert kv.get("lock:k") is None
    assert c.get_or_load("k", lambda: 7) == 7 and kv.get("lock:k") is None


def test_lock_has_expiry_so_crashed_holder_cannot_deadlock():
    kv = FakeKV()
    ShieldedCache(kv).get_or_load("k", lambda: kv.ttl.get("lock:k"))
    assert json.loads(kv.get("k")) == LOCK_TTL_S


def test_unlock_does_not_delete_someone_elses_lock():
    kv = FakeKV()
    kv.set("lock:k", "other-owner")
    assert kv.eval("", 1, "lock:k", "my-token") == 0 and kv.get("lock:k") == "other-owner"


def test_stuck_lock_fails_open_after_timeout(monkeypatch):
    import app.cache as mod
    monkeypatch.setattr(mod, "WAIT_TIMEOUT_S", 0.1)
    kv = FakeKV()
    kv.set("lock:k", "stuck-holder")
    assert ShieldedCache(kv).get_or_load("k", lambda: "fresh") == "fresh"


def test_invalidate_forces_reload():
    c = ShieldedCache(FakeKV())
    assert c.get_or_load("k", lambda: 1) == 1
    c.invalidate("k")
    assert c.get_or_load("k", lambda: 2) == 2
