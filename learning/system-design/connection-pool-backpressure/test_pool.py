import threading
import time

import pytest

from load_test import run
from pool import ConnectionPool, LoadShedError, PoolExhaustedError, query_with_pool


def test_acquire_and_release_roundtrip():
    pool = ConnectionPool(2, acquire_timeout=0.1)
    a, b = pool.acquire(), pool.acquire()
    assert {a, b} == {0, 1}
    assert pool.available == 0
    pool.release(a)
    assert pool.available == 1


def test_timeout_raises_pool_exhausted():
    pool = ConnectionPool(1, acquire_timeout=0.1)
    pool.acquire()
    start = time.perf_counter()
    with pytest.raises(PoolExhaustedError):
        pool.acquire()
    assert 0.09 <= time.perf_counter() - start < 0.5


def test_waiter_is_served_when_slot_released():
    pool = ConnectionPool(1, acquire_timeout=1.0)
    conn = pool.acquire()
    got = []
    t = threading.Thread(target=lambda: got.append(pool.acquire()))
    t.start()
    time.sleep(0.1)
    assert pool.waiting == 1
    pool.release(conn)
    t.join(1)
    assert got == [conn]
    assert pool.waiting == 0


def test_slot_released_when_query_fails(monkeypatch):
    pool = ConnectionPool(1, acquire_timeout=0.1)

    def boom(_d):
        raise RuntimeError("db error")

    monkeypatch.setattr("pool.run_query", boom)
    with pytest.raises(RuntimeError):
        query_with_pool(pool, 0)
    assert pool.available == 1


def test_load_shedding_rejects_instantly_when_queue_full():
    pool = ConnectionPool(1, acquire_timeout=1.0, max_waiters=1)
    pool.acquire()
    waiter = threading.Thread(target=lambda: _swallow(pool))
    waiter.start()
    time.sleep(0.1)
    start = time.perf_counter()
    with pytest.raises(LoadShedError):
        pool.acquire()
    assert time.perf_counter() - start < 0.05
    waiter.join(2)


def _swallow(pool):
    try:
        pool.acquire()
    except PoolExhaustedError:
        pass


@pytest.mark.parametrize("kwargs", [{"size": 0}, {"acquire_timeout": -1}, {"max_waiters": -1}])
def test_invalid_config_rejected(kwargs):
    with pytest.raises(ValueError):
        ConnectionPool(**kwargs)


def test_overload_backpressure_scenario():
    # 20 requests, 2 slots, 0.1s queries, 0.35s timeout -> ~ 2 per 0.1s => some fail
    m = run(requests=20, pool_size=2, timeout=0.35, query_time=0.1)
    assert m["succeeded_immediately"] == 2
    assert m["timed_out"] > 0 and m["shed"] == 0
    assert m["succeeded_immediately"] + m["succeeded_after_queueing"] + m["timed_out"] == 20


def test_overload_load_shedding_fails_fast():
    m = run(requests=20, pool_size=2, timeout=2.0, query_time=0.1, max_waiters=3)
    assert m["shed"] > 0
    assert m["max_wait_s"] < 1.0  # nobody waits for the full 2s timeout
