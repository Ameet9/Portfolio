import asyncio
import random
import time

import pytest

from shadowmirror import Mirror, Req, Resp, compare


def j(s: str) -> bytes:
    return s.encode()


async def ok(req): return Resp(200, j('{"v": 1}'))


async def make(primary=ok, shadow=ok, **kw):
    m = Mirror(primary, shadow, **kw)
    await m.start()
    return m


async def test_client_gets_primary_response_and_matching_shadow_is_counted():
    m = await make()
    r = await m.handle(Req("GET", "/x"))
    await m.stop()
    assert r == Resp(200, j('{"v": 1}'))
    assert (m.stats.compared, m.stats.matches, m.stats.mismatches) == (1, 1, 0)


async def test_mismatch_is_recorded_but_client_still_gets_primary():
    async def shadow(req): return Resp(200, j('{"v": 2}'))
    m = await make(shadow=shadow)
    r = await m.handle(Req("GET", "/x"))
    await m.stop()
    assert r.body == j('{"v": 1}')
    assert m.stats.mismatches == 1 and m.diffs[0]["why"] == "json body differs"


async def test_status_difference_detected():
    async def shadow(req): return Resp(500, b"")
    m = await make(shadow=shadow)
    await m.handle(Req("GET", "/x")); await m.stop()
    assert m.diffs[0]["why"] == "status 200 != 500"


async def test_slow_shadow_does_not_slow_the_user():
    async def slow(req):
        await asyncio.sleep(5)
        return Resp(200)
    m = await make(shadow=slow, timeout=0.2)
    t = time.perf_counter()
    for _ in range(20):
        await m.handle(Req("GET", "/x"))
    assert time.perf_counter() - t < 0.2                   # no waiting on the shadow
    await m.stop(drain=True)
    assert m.stats.shadow_timeouts == m.stats.queued and m.stats.queued > 0


async def test_crashing_shadow_never_reaches_the_user():
    async def bad(req): raise RuntimeError("shadow bug")
    m = await make(shadow=bad)
    r = await m.handle(Req("GET", "/x")); await m.stop()
    assert r.status == 200 and m.stats.shadow_errors == 1


async def test_queue_full_drops_instead_of_growing_or_blocking():
    gate = asyncio.Event()
    async def blocked(req):
        await gate.wait(); return Resp(200)
    m = await make(shadow=blocked, queue_size=3, workers=1, timeout=10)
    for _ in range(50):
        await m.handle(Req("GET", "/x"))
    s = m.stats
    assert s.queued <= 3 + 1 and s.dropped_queue_full >= 46      # 3 waiting + 1 held by the worker
    gate.set(); await m.stop()


async def test_primary_error_propagates_and_nothing_is_mirrored():
    async def boom(req): raise ValueError("primary down")
    m = await make(primary=boom)
    with pytest.raises(ValueError):
        await m.handle(Req("GET", "/x"))
    await m.stop()
    assert m.stats.queued == 0


async def test_unsafe_methods_not_mirrored_by_default():
    m = await make()
    for method in ("POST", "PUT", "DELETE", "PATCH"):
        await m.handle(Req(method, "/pay"))
    await m.stop()
    assert m.stats.skipped_method == 4 and m.stats.queued == 0


async def test_credentials_stripped_from_the_copy():
    seen = {}
    async def shadow(req):
        seen.update(req.headers); return Resp(200, j('{"v": 1}'))
    m = await make(shadow=shadow)
    await m.handle(Req("GET", "/x", {"Authorization": "Bearer s3cret", "Cookie": "sid=1", "X-Api-Key": "k", "Accept": "json"}))
    await m.stop()
    assert seen == {"Accept": "json"}


async def test_sampling_rate_is_respected():
    m = await make(sample_rate=0.25, rng=random.Random(1), queue_size=5000)
    for _ in range(4000):
        await m.handle(Req("GET", "/x"))
    await m.stop()
    assert 800 < m.stats.queued < 1200
    assert m.stats.queued + m.stats.sampled_out == 4000


async def test_zero_sampling_mirrors_nothing():
    m = await make(sample_rate=0.0)
    for _ in range(50):
        await m.handle(Req("GET", "/x"))
    await m.stop()
    assert m.stats.queued == 0 and m.stats.sampled_out == 50


def test_compare_ignores_volatile_fields_anywhere():
    a = Resp(200, j('{"id": 1, "ts": 111, "items": [{"n": 1, "ts": 5}]}'))
    b = Resp(200, j('{"id": 1, "ts": 999, "items": [{"n": 1, "ts": 6}]}'))
    assert compare(a, b) == "json body differs"
    assert compare(a, b, frozenset({"ts"})) is None


def test_compare_non_json_bytes():
    assert compare(Resp(200, b"abc"), Resp(200, b"abc")) is None
    assert compare(Resp(200, b"abc"), Resp(200, b"abd")) == "body bytes differ"


def test_config_validation():
    with pytest.raises(ValueError):
        Mirror(ok, ok, sample_rate=1.5)
    with pytest.raises(ValueError):
        Mirror(ok, ok, queue_size=0)
    with pytest.raises(ValueError):
        Mirror(ok, ok, timeout=0)
