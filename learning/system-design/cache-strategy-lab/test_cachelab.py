import time

import pytest

from cachelab import CacheAside, MiniRedis, SlowDB, WriteBehind, WriteThrough


@pytest.fixture
def parts():
    return SlowDB(0.01), MiniRedis()


def test_slowdb_is_actually_slow():
    db = SlowDB(0.05)
    t = time.perf_counter()
    db.get("x")
    assert time.perf_counter() - t >= 0.05


def test_cache_aside_second_read_is_a_hit(parts):
    db, cache = parts
    db.set("a", "1")
    s = CacheAside(db, cache)
    assert s.read("a") == "1"
    before = db.reads
    assert s.read("a") == "1"
    assert db.reads == before


def test_cache_aside_write_invalidates_instead_of_updating(parts):
    db, cache = parts
    s = CacheAside(db, cache)
    s.write("a", "1")
    assert cache.get("a") is None
    assert s.read("a") == "1"          # repopulated from DB
    s.write("a", "2")
    assert cache.get("a") is None
    assert s.read("a") == "2"


def test_cache_aside_failed_db_write_leaves_cache_untouched(parts):
    db, cache = parts
    s = CacheAside(db, cache)
    s.write("a", "1"); s.read("a")
    db.set_many = lambda items: (_ for _ in ()).throw(RuntimeError("db down"))
    with pytest.raises(RuntimeError):
        s.write("a", "2")
    assert s.read("a") == "1"          # cache and DB still agree


def test_write_through_updates_both_synchronously(parts):
    db, cache = parts
    s = WriteThrough(db, cache)
    s.write("a", "1")
    assert db.peek("a") == "1" and cache.get("a") == "1"


def test_write_through_pays_db_latency_on_write():
    db = SlowDB(0.05)
    s = WriteThrough(db, MiniRedis())
    t = time.perf_counter()
    s.write("a", "1")
    assert time.perf_counter() - t >= 0.05


def test_write_behind_returns_fast_and_db_lags():
    db = SlowDB(0.2)
    s = WriteBehind(db, MiniRedis(), flush_interval_s=10)
    t = time.perf_counter()
    s.write("a", "1")
    assert time.perf_counter() - t < 0.05
    assert db.peek("a") is None
    assert s.read("a") == "1"          # read-your-writes via cache/pending
    s.close()
    assert db.peek("a") == "1"         # graceful close drains


def test_write_behind_coalesces_writes_to_same_key():
    db = SlowDB(0.001)
    s = WriteBehind(db, MiniRedis(), flush_interval_s=10)
    for i in range(50):
        s.write("hot", str(i))
    s.flush()
    assert db.write_calls == 1 and db.peek("hot") == "49"
    s.close()


def test_write_behind_background_thread_flushes():
    db = SlowDB(0.001)
    s = WriteBehind(db, MiniRedis(), flush_interval_s=0.05)
    s.write("a", "1")
    deadline = time.time() + 2
    while db.peek("a") is None and time.time() < deadline:
        time.sleep(0.01)
    assert db.peek("a") == "1"
    s.close()


def test_write_behind_crash_loses_acknowledged_writes():
    db = SlowDB(0.001)
    s = WriteBehind(db, MiniRedis(), flush_interval_s=10)
    s.write("a", "1"); s.write("b", "2")
    assert s.crash() == 2
    assert db.peek("a") is None and db.peek("b") is None


def test_write_behind_failed_flush_requeues_without_clobbering_newer_write():
    db = SlowDB(0.001)
    s = WriteBehind(db, MiniRedis(), flush_interval_s=10)
    s.write("a", "old")
    real = db.set_many
    def boom(items):
        s.write("a", "new")            # newer write lands mid-flush
        raise RuntimeError("db down")
    db.set_many = boom
    with pytest.raises(RuntimeError):
        s.flush()
    db.set_many = real
    s.flush()
    assert db.peek("a") == "new"
    s.close()
