import asyncio
import threading
import time

import httpx
import pytest

from fake_pg import FakeServer, TooManyConnections
from loadtest import hammer
from pool import ConnectionPool, PoolTimeout
from sizing import avg_connections_in_use, max_throughput_per_s, recommended_pool_size


# --- sizing (Little's Law) -------------------------------------------------
def test_interview_example_200rps_15ms():
    assert avg_connections_in_use(200, 0.015) == pytest.approx(3.0)
    assert recommended_pool_size(200, 0.015, headroom=2.0) == 6


def test_pool_size_never_below_one():
    assert recommended_pool_size(0, 0.01) == 1


def test_max_throughput():
    assert max_throughput_per_s(10, 0.05) == pytest.approx(200)


@pytest.mark.parametrize("args", [(-1, 0.1), (1, -0.1)])
def test_sizing_rejects_negative(args):
    with pytest.raises(ValueError):
        avg_connections_in_use(*args)


# --- fake server -----------------------------------------------------------
def test_server_enforces_max_connections():
    s = FakeServer(max_connections=2, connect_s=0, query_s=0)
    a, b = s.connect(), s.connect()
    with pytest.raises(TooManyConnections):
        s.connect()
    a.close()
    s.connect()  # slot freed
    b.close()


# --- pool ------------------------------------------------------------------
def make_pool(size=2, timeout=0.2):
    s = FakeServer(max_connections=15, connect_s=0, query_s=0)
    return s, ConnectionPool(s.connect, size=size, timeout=timeout)


def test_pool_reuses_connections():
    s, p = make_pool()
    for _ in range(20):
        with p.connection() as c:
            c.query_one()
    assert s.total_connects == 1


def test_pool_never_exceeds_size():
    s, p = make_pool(size=3, timeout=2)
    s.query_s = 0.02

    def work():
        with p.connection() as c:
            c.query_one()

    threads = [threading.Thread(target=work) for _ in range(30)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert s.peak_open <= 3


def test_exhausted_pool_times_out_instead_of_hanging():
    _, p = make_pool(size=1, timeout=0.1)
    with p.connection():
        start = time.perf_counter()
        with pytest.raises(PoolTimeout):
            with p.connection():
                pass
        assert time.perf_counter() - start < 1


def test_factory_failure_does_not_leak_a_slot():
    calls = {"n": 0}

    def flaky():
        calls["n"] += 1
        if calls["n"] == 1:
            raise TooManyConnections("boom")
        return FakeServer(connect_s=0).connect()

    p = ConnectionPool(flaky, size=1, timeout=0.1)
    with pytest.raises(TooManyConnections):
        with p.connection():
            pass
    with p.connection():  # slot was returned
        pass


def test_connection_returned_when_body_raises():
    _, p = make_pool(size=1, timeout=0.1)
    with pytest.raises(RuntimeError):
        with p.connection():
            raise RuntimeError
    with p.connection():
        pass


def test_invalid_size():
    with pytest.raises(ValueError):
        ConnectionPool(lambda: None, size=0)


# --- end to end: the lab's actual claim ------------------------------------
def test_naive_fails_under_concurrency_and_pooled_does_not():
    import app as app_module

    app_module.server.connect_s = 0.01
    app_module.server.query_s = 0.03

    async def run():
        transport = httpx.ASGITransport(app=app_module.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://t", timeout=30) as c:
            naive = await hammer(c, "/naive", concurrency=40, rounds=2)
            pooled = await hammer(c, "/pooled", concurrency=40, rounds=2)
            return naive, pooled

    naive, pooled = asyncio.run(run())
    assert naive.errors > 0
    assert pooled.errors == 0
    assert app_module.server.peak_open <= 15
