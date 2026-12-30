import asyncio

import httpx
import pytest

from app import create_app
from dripgate import LeakyBucket, TokenBucket

TOKEN = "dripgate-token-0123"


def test_overflow_is_rejected_at_capacity():
    b = LeakyBucket(3, 10)
    assert [b.offer(i) for i in range(5)] == [True, True, True, False, False]
    assert (b.metrics.accepted, b.metrics.rejected, b.depth) == (3, 2, 3)


@pytest.mark.parametrize("cap,rate", [(0, 1), (-1, 1), (1, 0), (1, -5), (1, 10_001)])
def test_parameter_validation(cap, rate):
    with pytest.raises(ValueError):
        LeakyBucket(cap, rate)


def test_fifo_order_is_preserved():
    async def go():
        seen = []
        b = LeakyBucket(10, 50, handler=seen.append)
        for i in range(5): b.offer(i)
        b.start(); await asyncio.sleep(0.25); await b.stop()
        return seen
    assert asyncio.run(go()) == [0, 1, 2, 3, 4]


def test_output_is_smooth_regardless_of_input_burst():
    async def go():
        b = LeakyBucket(15, 50)                                # 20 ms between drips (Windows timers tick at ~15.6 ms, so stay above that)
        for i in range(15): b.offer(i)                         # all at once
        b.start(); await asyncio.sleep(0.45); await b.stop()
        return b.metrics
    m = asyncio.run(go())
    assert m.processed >= 14
    assert min(m.intervals()) >= 0.0165                         # never two drips closer than ~90% of the interval: no burst leaves the gate
    assert 0.0165 <= m.summary()["mean_interval"] <= 0.034


def test_drip_rate_is_independent_of_burst_size():
    async def run(n):
        b = LeakyBucket(1000, 50)
        for i in range(n): b.offer(i)
        b.start(); await asyncio.sleep(0.5); await b.stop()
        return b.metrics.processed
    small, big, huge = asyncio.run(run(40)), asyncio.run(run(400)), asyncio.run(run(900))
    assert abs(big - huge) <= 3 and 15 <= big <= 26             # ~50/s x 0.5 s whatever the backlog
    assert small <= big + 1


def test_a_failing_handler_does_not_stop_the_leak():
    async def go():
        done = []
        def h(x):
            if x == 1: raise RuntimeError("boom")
            done.append(x)
        b = LeakyBucket(10, 50, handler=h)
        for i in range(4): b.offer(i)
        b.start(); await asyncio.sleep(0.2); await b.stop()
        return done, b.metrics.processed
    assert asyncio.run(go()) == ([0, 2, 3], 4)


def test_worker_crash_leaves_queue_unprocessed_until_restarted():
    """What the interview answer says: if the leak worker dies, requests pile up (and then get 429s)."""
    async def go():
        b = LeakyBucket(5, 50)
        for i in range(8): b.offer(i)
        assert (b.depth, b.metrics.rejected) == (5, 3)
        b.start(); await asyncio.sleep(0.05); await b.stop()
        drained = b.depth
        b.start(); await asyncio.sleep(0.3); await b.stop()  # a supervisor restart
        return drained, b.depth
    d1, d2 = asyncio.run(go())
    assert d1 < 5 and d2 == 0


def test_stop_without_start_and_double_start_are_safe():
    async def go():
        b = LeakyBucket(2, 100); await b.stop(); b.start(); t = b._task; b.start()
        assert b._task is t; await b.stop()
    asyncio.run(go())


def test_token_bucket_lets_a_burst_through_then_limits():
    now = [0.0]
    tb = TokenBucket(capacity=20, refill_rate=10, clock=lambda: now[0])
    allowed = sum(tb.allow() for _ in range(100))
    assert allowed == 20                                        # 20 pass at the same instant: a burst
    now[0] += 1.0
    assert sum(tb.allow() for _ in range(100)) == 10            # then ~10 per second
    now[0] += 100.0
    assert sum(tb.allow() for _ in range(100)) == 20            # tokens never exceed capacity


def test_leaky_vs_token_at_the_same_burst():
    """Same burst of 100: the token bucket lets 20 out at the same instant, the leaky bucket never lets two out within an interval."""
    now = [0.0]
    tb = TokenBucket(20, 10, clock=lambda: now[0])
    released_at_t0 = sum(tb.allow() for _ in range(100))
    async def go():
        b = LeakyBucket(20, 50)
        for i in range(100): b.offer(i)
        b.start(); await asyncio.sleep(0.45); await b.stop()
        return b.metrics
    m = asyncio.run(go())
    assert released_at_t0 == 20
    assert min(m.intervals()) >= 0.0165


def test_token_bucket_validation():
    with pytest.raises(ValueError): TokenBucket(0, 1)
    with pytest.raises(ValueError): TokenBucket(1, 0)


def test_http_burst_gets_429_with_retry_after_and_metrics():
    async def go():
        b = LeakyBucket(10, 50)
        app = create_app(b, TOKEN)
        b.start()
        H = {"Authorization": f"Bearer {TOKEN}"}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t", headers=H) as c:
            rs = await asyncio.gather(*[c.post("/request", json={"i": i}) for i in range(40)])
            await asyncio.sleep(0.45)
            m = (await c.get("/metrics")).json()
        await b.stop()
        return rs, m
    rs, m = asyncio.run(go())
    codes = [r.status_code for r in rs]
    assert codes.count(202) >= 10 and codes.count(429) >= 20 and codes.count(202) + codes.count(429) == 40
    assert all(r.headers["retry-after"].isdigit() for r in rs if r.status_code == 429)
    assert m["processed"] == m["accepted"] and m["rejected"] == codes.count(429)


def test_http_auth_required():
    async def go():
        app = create_app(LeakyBucket(1, 1), TOKEN)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            return [(await c.post("/request")).status_code, (await c.get("/metrics")).status_code,
                    (await c.post("/request", headers={"Authorization": "Bearer nope-nope-nope-nope"})).status_code]
    assert asyncio.run(go()) == [401, 401, 401]
    with pytest.raises(ValueError):
        create_app(LeakyBucket(1, 1), "short")
