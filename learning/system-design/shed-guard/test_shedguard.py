import asyncio

import httpx
import pytest

from app import create_app
from gate import AdaptiveLimit, Shed, ShedGate, percentile


class Blocker:
    """Work items that finish only when released, so tests control exactly who is queued and who is running."""

    def __init__(self):
        self.release = asyncio.Event()
        self.order: list[str] = []

    def job(self, name):
        async def run():
            await self.release.wait()
            self.order.append(name)
            return name
        return run


async def settle(n=5):
    for _ in range(n):
        await asyncio.sleep(0)


async def occupy_workers(gate, blocker, n):
    """Start n jobs so every worker is busy; afterwards depth() is 0 and new submissions queue."""
    tasks = [asyncio.create_task(gate.submit("high", blocker.job(f"busy{i}"))) for i in range(n)]
    await settle()
    assert gate.depth() == 0
    return tasks


async def test_each_priority_is_shed_at_its_own_threshold():
    gate = ShedGate(limit=10, workers=1); gate.start()
    b = Blocker(); busy = await occupy_workers(gate, b, 1)
    queued = []
    for i in range(5):                                    # depth 0..4: everyone is admitted
        queued.append(asyncio.create_task(gate.submit("low", b.job(f"l{i}"))))
    await settle()
    assert gate.depth() == 5
    with pytest.raises(Shed):                             # depth 5 = 50% -> low is shed
        await gate.submit("low", b.job("x"))
    for i in range(3):                                    # normal still fits until 80%
        queued.append(asyncio.create_task(gate.submit("normal", b.job(f"n{i}"))))
    await settle()
    assert gate.depth() == 8
    with pytest.raises(Shed):
        await gate.submit("normal", b.job("x"))
    for i in range(2):                                    # high fits until completely full
        queued.append(asyncio.create_task(gate.submit("high", b.job(f"h{i}"))))
    await settle()
    assert gate.depth() == 10
    with pytest.raises(Shed):
        await gate.submit("high", b.job("x"))
    snap = gate.snapshot()
    assert snap["shed"] == {"high": 1, "normal": 1, "low": 1}
    b.release.set()
    await asyncio.gather(*busy, *queued)
    await gate.stop()


async def test_service_order_is_high_then_normal_then_low_fifo_within_class():
    gate = ShedGate(limit=50, workers=1); gate.start()
    b = Blocker(); busy = await occupy_workers(gate, b, 1)
    ts = [asyncio.create_task(gate.submit(p, b.job(n))) for p, n in
          [("low", "low1"), ("normal", "norm1"), ("low", "low2"), ("high", "high1"), ("normal", "norm2"), ("high", "high2")]]
    await settle()
    b.release.set()
    await asyncio.gather(*busy, *ts)
    assert b.order == ["busy0", "high1", "high2", "norm1", "norm2", "low1", "low2"]
    await gate.stop()


async def test_shedding_is_immediate_and_never_waits_on_the_queue():
    gate = ShedGate(limit=2, workers=1); gate.start()
    b = Blocker(); busy = await occupy_workers(gate, b, 1)
    q = [asyncio.create_task(gate.submit("high", b.job("q"))) for _ in range(2)]
    await settle()
    loop = asyncio.get_running_loop(); t0 = loop.time()
    with pytest.raises(Shed):
        await asyncio.wait_for(gate.submit("high", b.job("x")), timeout=0.5)   # would time out if it queued
    assert loop.time() - t0 < 0.1
    b.release.set(); await asyncio.gather(*busy, *q); await gate.stop()


async def test_retry_after_is_at_least_one_and_grows_with_backlog():
    gate = ShedGate(limit=1000, workers=2, clock=lambda: 0.0)
    gate._service.extend([2.0] * 10)
    assert gate.retry_after() == 1                        # empty queue
    for _ in range(40):
        gate._q["low"].append(object())                   # type: ignore[arg-type]
    assert gate.retry_after() == 40                       # 40 queued * 2 s / 2 workers


async def test_requests_that_waited_too_long_expire_instead_of_being_processed():
    now = [0.0]
    gate = ShedGate(limit=10, workers=1, max_wait=5.0, clock=lambda: now[0]); gate.start()
    b = Blocker(); busy = await occupy_workers(gate, b, 1)
    ran = []
    async def stale(): ran.append("stale"); return 1
    t = asyncio.create_task(gate.submit("low", stale))
    await settle()
    now[0] = 6.0                                           # the client has certainly timed out by now
    b.release.set(); await asyncio.gather(*busy)
    with pytest.raises(Shed) as e:
        await t
    assert e.value.reason == "expired in queue" and ran == [] and gate.snapshot()["expired"]["low"] == 1
    await gate.stop()


async def test_downstream_failure_reaches_the_caller_and_does_not_kill_the_worker():
    gate = ShedGate(limit=5, workers=1); gate.start()
    async def boom(): raise RuntimeError("downstream 500")
    async def ok(): return "fine"
    with pytest.raises(RuntimeError):
        await gate.submit("normal", boom)
    assert await gate.submit("normal", ok) == "fine"
    assert gate.snapshot()["failed"] == 1
    await gate.stop()


async def test_a_caller_that_gives_up_is_skipped_not_processed():
    gate = ShedGate(limit=10, workers=1); gate.start()
    b = Blocker(); busy = await occupy_workers(gate, b, 1)
    ran = []
    async def work(): ran.append(1)
    t = asyncio.create_task(gate.submit("normal", work)); await settle()
    t.cancel(); await settle()
    b.release.set(); await asyncio.gather(*busy); await settle()
    assert ran == [] and gate.depth() == 0
    await gate.stop()


async def test_stop_fails_pending_requests_instead_of_hanging_them():
    gate = ShedGate(limit=10, workers=1); gate.start()
    b = Blocker(); await occupy_workers(gate, b, 1)
    t = asyncio.create_task(gate.submit("normal", b.job("q"))); await settle()
    await gate.stop()
    with pytest.raises(Shed):
        await t


def test_bad_constructor_args_and_priority():
    for kw in ({"limit": 0}, {"workers": 0}, {"max_wait": 0}):
        with pytest.raises(ValueError):
            ShedGate(**kw)


async def test_unknown_priority_is_rejected():
    gate = ShedGate(); gate.start()
    with pytest.raises(ValueError):
        await gate.submit("urgent", lambda: None)            # type: ignore[arg-type]
    await gate.stop()


def test_adaptive_limit_shrinks_on_slow_p95_and_grows_when_healthy():
    a = AdaptiveLimit(100, target_p95=1.0, window=10)
    for _ in range(10): a.record(3.0)
    assert a.limit == 80
    for _ in range(10): a.record(3.0)
    assert a.limit == 64
    for _ in range(10): a.record(0.1)
    assert a.limit == 65
    for _ in range(2000): a.record(9.0)
    assert a.limit == a.floor                                 # never below the floor
    b = AdaptiveLimit(999, ceiling=1000, window=1)
    for _ in range(5): b.record(0.0)
    assert b.limit == 1000


async def test_adaptive_gate_uses_the_adaptive_limit_for_admission():
    ad = AdaptiveLimit(4, floor=2, window=100)
    gate = ShedGate(limit=1000, workers=1, adaptive=ad); gate.start()
    assert gate.limit == 4
    ad.limit = 2
    b = Blocker(); busy = await occupy_workers(gate, b, 1)
    q = asyncio.create_task(gate.submit("high", b.job("q"))); await settle()
    q2 = asyncio.create_task(gate.submit("high", b.job("q2"))); await settle()
    with pytest.raises(Shed):
        await gate.submit("high", b.job("x"))
    b.release.set(); await asyncio.gather(*busy, q, q2); await gate.stop()


def test_percentile():
    assert percentile([], 0.95) == 0.0 and percentile([1, 2, 3, 4, 5], 0.95) == 5 and percentile([1, 2, 3, 4], 0.5) == 2


# ---------------- HTTP layer ----------------
async def make_client(gate, work=None, **kw):
    app = create_app(gate, work)
    cm = app.router.lifespan_context(app)
    await cm.__aenter__()
    client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t", **kw)
    return client, cm


async def test_http_ok_503_with_retry_after_and_400():
    b = Blocker()
    gate = ShedGate(limit=2, workers=1)
    async def work(): return await b.job("w")()
    client, cm = await make_client(gate, work)
    reqs = []
    for want_depth, accepted in ((0, 1), (1, 2), (2, 3)):         # one at a time: 1 running, then 2 queued
        reqs.append(asyncio.create_task(client.post("/process", headers={"X-Priority": "high"})))
        for _ in range(300):
            if sum(gate.snapshot()["accepted"].values()) == accepted and gate.depth() == want_depth:
                break
            await asyncio.sleep(0.01)
        assert gate.depth() == want_depth
    r = await client.post("/process", headers={"X-Priority": "high"})
    assert r.status_code == 503 and int(r.headers["Retry-After"]) >= 1 and r.json()["detail"] == "overloaded"
    bad = await client.post("/process", headers={"X-Priority": "urgent"})
    assert bad.status_code == 400
    b.release.set()
    done = await asyncio.gather(*reqs)
    assert [d.status_code for d in done] == [200, 200, 200] and done[0].json() == "w"
    assert (await client.post("/process")).status_code == 200      # default priority = normal
    m = (await client.get("/metrics")).json()
    assert m["shed"]["high"] == 1 and m["completed"] == 4 and m["queue_depth"] == 0
    await client.aclose(); await cm.__aexit__(None, None, None)


async def test_metrics_token_enforced_when_configured(monkeypatch):
    monkeypatch.setenv("SHEDGUARD_METRICS_TOKEN", "s3cret-token-value")
    client, cm = await make_client(ShedGate())
    assert (await client.get("/metrics")).status_code == 401
    assert (await client.get("/metrics", headers={"Authorization": "Bearer nope"})).status_code == 401
    ok = await client.get("/metrics", headers={"Authorization": "Bearer s3cret-token-value"})
    assert ok.status_code == 200 and "queue_depth" in ok.json()
    await client.aclose(); await cm.__aexit__(None, None, None)
