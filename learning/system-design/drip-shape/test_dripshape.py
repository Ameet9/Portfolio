import asyncio
import time

import httpx
import pytest

from app import create_app
from dripshape import LeakyBucket, Shaper


def test_first_request_is_immediate():
    assert LeakyBucket(10, 5).admit(0.0) == 0.0


def test_burst_is_spaced_evenly():
    b = LeakyBucket(10, 100)
    delays = [b.admit(0.0) for _ in range(5)]
    assert delays == pytest.approx([0.0, 0.1, 0.2, 0.3, 0.4])


def test_rejects_when_queue_full_and_accepts_after_drain():
    b = LeakyBucket(10, 3)
    assert [b.admit(0.0) is not None for _ in range(5)] == [True, True, True, False, False]
    assert b.admit(0.1) is not None  # one slot has drained


def test_idle_period_does_not_bank_credit():
    b = LeakyBucket(10, 100)
    b.admit(0.0)
    delays = [b.admit(100.0) for _ in range(3)]  # long idle, then a burst
    assert delays == pytest.approx([0.0, 0.1, 0.2])  # still shaped, no burst allowance


def test_queued_counts():
    b = LeakyBucket(10, 10)
    for _ in range(4):
        b.admit(0.0)
    assert b.queued(0.0) == 4
    assert b.queued(0.25) == 2
    assert b.queued(5.0) == 0


def test_rejected_requests_do_not_consume_slots():
    b = LeakyBucket(10, 1)
    b.admit(0.0)
    assert b.admit(0.0) is None
    assert b.admit(0.1) == pytest.approx(0.0)


@pytest.mark.parametrize("rate,cap", [(0, 1), (-1, 1), (1, 0)])
def test_invalid_args(rate, cap):
    with pytest.raises(ValueError):
        LeakyBucket(rate, cap)


def test_output_rate_never_exceeds_configured_rate():
    b = LeakyBucket(5, 1000)
    t = 0.0
    release = []
    for i in range(200):
        t += 0.01 * (i % 3)  # irregular arrivals
        d = b.admit(t)
        release.append(t + d)
    release.sort()
    gaps = [b_ - a for a, b_ in zip(release, release[1:])]
    assert min(gaps) >= 0.2 - 1e-9


async def test_shaper_sleeps_for_delay():
    slept = []

    async def fake_sleep(d):
        slept.append(d)

    s = Shaper(10, 5, clock=lambda: 0.0, sleep=fake_sleep)
    assert [await s.acquire() for _ in range(3)] == [True] * 3
    assert slept == pytest.approx([0.1, 0.2])  # first needs no sleep
    assert s.released == 3


async def test_shaper_counts_rejections():
    async def fake_sleep(d):
        pass

    s = Shaper(10, 1, clock=lambda: 0.0, sleep=fake_sleep)
    assert await s.acquire() and not await s.acquire()
    assert s.rejected == 1


async def test_http_burst_is_spread_over_time_and_overflow_gets_429():
    s = Shaper(20, 5)
    app = create_app(s)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        t0 = time.monotonic()
        rs = await asyncio.gather(*[c.get("/work") for _ in range(8)])
        elapsed = time.monotonic() - t0
    codes = sorted(r.status_code for r in rs)
    assert codes == [200] * 5 + [429] * 3
    assert all(r.headers["retry-after"] == "1" for r in rs if r.status_code == 429)
    assert elapsed >= 0.15  # 5 requests at 20/s: last released at ~0.2 s
