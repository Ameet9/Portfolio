import asyncio

import httpx
import pytest

from app import create_app
from singleflight import SingleFlight


class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def counting(delay=0.05, result="v", fail=None):
    calls = {"n": 0}

    async def fn():
        calls["n"] += 1
        await asyncio.sleep(delay)
        if fail:
            raise fail
        return result

    return fn, calls


# --- the problem, then the fix ---------------------------------------------------------------------------


async def test_without_coalescing_every_caller_runs_the_work():
    fn, calls = counting()
    await asyncio.gather(*[fn() for _ in range(20)])
    assert calls["n"] == 20


async def test_twenty_concurrent_callers_share_one_execution():
    sf = SingleFlight()
    fn, calls = counting(result="shared")
    out = await asyncio.gather(*[sf.do("k", fn) for _ in range(20)])
    assert calls["n"] == 1 and out == ["shared"] * 20
    assert sf.stats.executions == 1 and sf.stats.shared == 19 and sf.stats.calls == 20


async def test_different_keys_do_not_share():
    sf = SingleFlight()
    fn, calls = counting()
    await asyncio.gather(sf.do("a", fn), sf.do("b", fn), sf.do("a", fn))
    assert calls["n"] == 2


async def test_sequential_calls_run_again_without_a_ttl():
    sf = SingleFlight()
    fn, calls = counting(delay=0)
    await sf.do("k", fn)
    await sf.do("k", fn)
    assert calls["n"] == 2 and sf.in_flight == 0


async def test_callers_get_the_identical_object():
    sf = SingleFlight()
    obj = object()

    async def fn():
        await asyncio.sleep(0.01)
        return obj

    a, b = await asyncio.gather(sf.do("k", fn), sf.do("k", fn))
    assert a is obj and b is obj


# --- errors ------------------------------------------------------------------------------------------------


async def test_error_reaches_every_waiter_and_key_is_released():
    sf = SingleFlight()
    fn, calls = counting(fail=ValueError("nope"))
    res = await asyncio.gather(*[sf.do("k", fn) for _ in range(5)], return_exceptions=True)
    assert calls["n"] == 1
    assert all(isinstance(r, ValueError) and str(r) == "nope" for r in res)
    assert sf.in_flight == 0


async def test_after_a_failure_the_next_caller_retries_the_work():
    sf = SingleFlight()
    state = {"n": 0}

    async def flaky():
        state["n"] += 1
        await asyncio.sleep(0)
        if state["n"] == 1:
            raise RuntimeError("first fails")
        return "ok"

    with pytest.raises(RuntimeError):
        await sf.do("k", flaky)
    assert await sf.do("k", flaky) == "ok"


async def test_errors_are_not_cached_even_with_a_ttl():
    clk = Clock()
    sf = SingleFlight(ttl=10, clock=clk)
    fn, calls = counting(delay=0, fail=ValueError("x"))
    for _ in range(2):
        with pytest.raises(ValueError):
            await sf.do("k", fn)
    assert calls["n"] == 2


# --- cancellation and timeouts -----------------------------------------------------------------------------


async def test_cancelling_the_first_caller_does_not_kill_the_shared_call():
    sf = SingleFlight()
    fn, calls = counting(delay=0.1, result="done")
    first = asyncio.create_task(sf.do("k", fn))
    await asyncio.sleep(0.01)
    second = asyncio.create_task(sf.do("k", fn))
    await asyncio.sleep(0.01)
    first.cancel()
    assert await second == "done"
    assert calls["n"] == 1 and first.cancelled()


async def test_a_waiter_timeout_only_affects_that_waiter():
    sf = SingleFlight()
    fn, calls = counting(delay=0.2, result="late")
    patient = asyncio.create_task(sf.do("k", fn))
    await asyncio.sleep(0.01)
    with pytest.raises(asyncio.TimeoutError):
        await sf.do("k", fn, timeout=0.02)
    assert await patient == "late"
    assert calls["n"] == 1


async def test_work_keeps_running_and_frees_the_key_after_all_waiters_cancel():
    sf = SingleFlight()
    fn, calls = counting(delay=0.05)
    t = asyncio.create_task(sf.do("k", fn))
    await asyncio.sleep(0.01)
    t.cancel()
    await asyncio.sleep(0.1)
    assert sf.in_flight == 0 and calls["n"] == 1


async def test_hanging_work_is_bounded_for_waiters_by_their_timeout():
    sf = SingleFlight()

    async def hang():
        await asyncio.sleep(3600)

    with pytest.raises(asyncio.TimeoutError):
        await sf.do("k", hang, timeout=0.02)
    # the hung call still occupies the key; later callers join it (and can time out) rather than pile up new work
    with pytest.raises(asyncio.TimeoutError):
        await sf.do("k", hang, timeout=0.02)
    assert sf.stats.executions == 1
    for t in list(sf._in_flight.values()):
        t.cancel()


# --- TTL cache ---------------------------------------------------------------------------------------------


async def test_ttl_serves_a_second_wave_from_cache():
    clk = Clock()
    sf = SingleFlight(ttl=3, clock=clk)
    fn, calls = counting(delay=0.01)
    await sf.do("k", fn)
    clk.t = 2.9
    await asyncio.gather(*[sf.do("k", fn) for _ in range(5)])
    assert calls["n"] == 1 and sf.stats.cache_hits == 5


async def test_ttl_expires_exactly_at_the_boundary():
    clk = Clock()
    sf = SingleFlight(ttl=3, clock=clk)
    fn, calls = counting(delay=0)
    await sf.do("k", fn)
    clk.t = 3.0
    await sf.do("k", fn)
    assert calls["n"] == 2


async def test_ttl_is_per_key():
    clk = Clock()
    sf = SingleFlight(ttl=3, clock=clk)
    fn, calls = counting(delay=0)
    await sf.do("a", fn)
    await sf.do("b", fn)
    assert calls["n"] == 2


def test_negative_ttl_rejected():
    with pytest.raises(ValueError):
        SingleFlight(ttl=-1)


# --- HTTP --------------------------------------------------------------------------------------------------


def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")


async def test_http_naive_runs_20_times_and_coalesced_runs_once():
    app = create_app(delay=0.05)
    async with client(app) as c:
        rn = await asyncio.gather(*[c.get("/naive/x") for _ in range(20)])
        rc = await asyncio.gather(*[c.get("/slow-data/x") for _ in range(20)])
        assert all(r.status_code == 200 for r in rn + rc)
        assert app.state.counters == {"naive": 20, "coalesced": 1}
        assert len({r.json()["computed_at"] for r in rc}) == 1      # one shared answer
        assert len({r.json()["computed_at"] for r in rn}) > 1        # 20 separate answers


async def test_http_error_is_502_for_everyone_and_not_stuck():
    app = create_app(delay=0.02)
    async with client(app) as c:
        rs = await asyncio.gather(*[c.get("/slow-data/boom") for _ in range(5)])
        assert [r.status_code for r in rs] == [502] * 5
        assert (await c.get("/stats")).json()["in_flight"] == 0
        assert app.state.counters["coalesced"] == 1


async def test_http_waiter_timeout_is_504():
    app = create_app(delay=0.3, waiter_timeout=0.02)
    async with client(app) as c:
        r = await c.get("/slow-data/x")
        assert r.status_code == 504
        await asyncio.sleep(0.4)


async def test_http_rejects_bad_keys():
    async with client(create_app(delay=0)) as c:
        assert (await c.get("/slow-data/" + "a" * 65)).status_code == 422
        assert (await c.get("/naive/a b")).status_code == 422


async def test_in_flight_is_visible_while_running_and_expired_entries_are_dropped():
    clk = Clock()
    sf = SingleFlight(ttl=1, clock=clk)
    fn, _ = counting(delay=0.05)
    t = asyncio.create_task(sf.do("k", fn))
    await asyncio.sleep(0.01)
    assert sf.in_flight == 1
    await t
    assert sf.in_flight == 0 and len(sf._cache) == 1
    clk.t = 5
    await sf.do("other", counting(delay=0)[0])
    await sf.do("k", counting(delay=0)[0])   # expired entry is replaced, not left to grow
    assert len(sf._cache) == 2


async def test_http_naive_error_is_502_and_ttl_option_caches():
    app = create_app(delay=0.01, ttl=5)
    async with client(app) as c:
        assert (await c.get("/naive/boom")).status_code == 502
        await c.get("/slow-data/x")
        await c.get("/slow-data/x")
        assert app.state.counters["coalesced"] == 1
