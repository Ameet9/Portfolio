import asyncio
import random
import time

import pytest

from hedge import HedgeStats, hedged_call, make_backend, percentile



def delayed(result, secs, calls=None, fail=False):
    async def f():
        if calls is not None:
            calls.append(result)
        try:
            await asyncio.sleep(secs)
        except asyncio.CancelledError:
            if calls is not None:
                calls.append(f"cancelled:{result}")
            raise
        if fail:
            raise RuntimeError(result)
        return result
    return f


def test_percentile_nearest_rank():
    data = list(range(1, 101))
    assert [percentile(data, p) for p in (50, 95, 99, 100)] == [50, 95, 99, 100]
    assert percentile([5], 1) == 5 and percentile([3, 1, 2], 50) == 2
    with pytest.raises(ValueError):
        percentile([], 50)
    for bad in (0, -1, 101):
        with pytest.raises(ValueError):
            percentile([1], bad)


async def test_fast_primary_never_hedges():
    calls, st = [], HedgeStats()
    r = await hedged_call([delayed("A", 0.01, calls), delayed("B", 0.01, calls)], delay=0.2, stats=st)
    assert r == "A" and calls == ["A"] and st.hedged == 0 and st.extra_calls == 0 and st.requests == 1


async def test_slow_primary_is_beaten_by_hedge_and_loser_is_cancelled():
    calls, st = [], HedgeStats()
    t = time.perf_counter()
    r = await hedged_call([delayed("slow", 1.0, calls), delayed("fast", 0.02, calls)], delay=0.05, stats=st)
    assert r == "fast" and time.perf_counter() - t < 0.5
    assert "cancelled:slow" in calls
    assert (st.hedged, st.extra_calls, st.cancelled) == (1, 1, 1)


async def test_hedge_not_sent_before_the_delay():
    calls = []
    await hedged_call([delayed("A", 0.15, calls), delayed("B", 0.01, calls)], delay=0.5)
    assert calls == ["A"]  # A finished before the 0.5 s hedge delay


async def test_primary_failure_triggers_immediate_retry_without_waiting_for_delay():
    t = time.perf_counter()
    r = await hedged_call([delayed("bad", 0.01, fail=True), delayed("good", 0.01)], delay=5.0)
    assert r == "good" and time.perf_counter() - t < 1.0


async def test_all_attempts_fail_raises_last_error_and_counts_failure():
    st = HedgeStats()
    with pytest.raises(RuntimeError, match="c"):
        await hedged_call([delayed("a", 0.01, fail=True), delayed("b", 0.01, fail=True), delayed("c", 0.01, fail=True)], delay=0.5, stats=st)
    assert st.failures == 1 and st.latencies == []


async def test_max_attempts_caps_duplicates():
    calls = []
    r = await hedged_call([delayed("A", 0.2, calls), delayed("B", 0.2, calls), delayed("C", 0.01, calls)], delay=0.02, max_attempts=2)
    assert "C" not in calls and r in ("A", "B")


async def test_zero_delay_sends_all_copies_at_once():
    calls = []
    await hedged_call([delayed("A", 0.05, calls), delayed("B", 0.01, calls)], delay=0)
    assert calls[:2] == ["A", "B"]


async def test_external_cancellation_cancels_every_inflight_attempt():
    calls = []
    task = asyncio.ensure_future(hedged_call([delayed("A", 5, calls), delayed("B", 5, calls)], delay=0.01))
    await asyncio.sleep(0.05)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert sorted(c for c in calls if c.startswith("cancelled")) == ["cancelled:A", "cancelled:B"]


async def test_validation():
    with pytest.raises(ValueError):
        await hedged_call([], 0.1)
    with pytest.raises(ValueError):
        await hedged_call([delayed("A", 0)], -1)
    with pytest.raises(ValueError):
        await hedged_call([delayed("A", 0)], 0.1, max_attempts=0)


async def test_hedge_rate_property():
    st = HedgeStats()
    assert st.hedge_rate == 0.0
    st.requests, st.hedged = 4, 1
    assert st.hedge_rate == 0.25


async def test_hedging_cuts_p99_in_a_tail_latency_simulation():
    """Scaled-down: fast 5 ms, slow 120 ms (10% of calls). Hedge after 25 ms to an independent replica."""
    rng = random.Random(42)
    replicas = [make_backend(f"r{i}", rng, fast=0.005, slow=0.12, slow_prob=0.10) for i in range(2)]
    n = 300
    sem = asyncio.Semaphore(20)

    async def one(hedge):
        async with sem:
            t = time.perf_counter()
            if hedge:
                await hedged_call(replicas, delay=0.025)
            else:
                await replicas[0]()
            return time.perf_counter() - t

    base = await asyncio.gather(*[one(False) for _ in range(n)])
    hedged = await asyncio.gather(*[one(True) for _ in range(n)])
    assert percentile(base, 99) > 0.10  # the tail is real
    assert percentile(hedged, 99) < percentile(base, 99) * 0.6
    assert abs(percentile(hedged, 50) - percentile(base, 50)) < 0.02  # the median barely moves


async def test_empty_backend_list_is_reported_as_such():
    with pytest.raises(ValueError, match="backend"):
        await hedged_call([], 0.1)


async def test_recorded_latency_is_the_real_elapsed_time_of_the_winner():
    st = HedgeStats()
    await hedged_call([delayed("slow", 1.0), delayed("fast", 0.05)], delay=0.05, stats=st)
    assert 0.09 < st.latencies[0] < 0.4  # ~ hedge delay + the fast backend, not the slow primary's 1.0 s
