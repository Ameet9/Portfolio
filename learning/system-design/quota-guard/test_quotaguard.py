import asyncio
import collections

import httpx
import pytest

from app import create_app, parse_weights
from bucket import TokenBucket
from fairqueue import FifoQueue, QueueFull, WeightedFairQueue
from loadtest import scenario
from scheduler import Scheduler


def drain(q, n=None):
    out = []
    while len(q) and (n is None or len(out) < n):
        out.append(q.pop()[0])
    return out


def test_fifo_lets_flooder_starve_others():
    q = FifoQueue()
    for _ in range(100):
        q.push("a", object())
    q.push("b", object())
    assert drain(q).index("b") == 100


def test_wfq_serves_small_tenants_early_with_equal_weights():
    q = WeightedFairQueue()
    for _ in range(100):
        q.push("a", object())
    for t in "bc":
        for _ in range(10):
            q.push(t, object())
    first30 = collections.Counter(drain(q, 30))
    assert first30["b"] == 10 and first30["c"] == 10 and first30["a"] == 10


def test_weights_give_proportional_share():
    q = WeightedFairQueue({"paid": 3, "free": 1})
    for _ in range(200):
        q.push("paid", object())
        q.push("free", object())
    served = collections.Counter(drain(q, 100))
    assert served["paid"] == pytest.approx(75, abs=2)
    assert served["free"] == pytest.approx(25, abs=2)


def test_idle_tenant_cannot_bank_credit():
    q = WeightedFairQueue()
    for _ in range(50):
        q.push("a", object())
    drain(q, 40)  # virtual time advances while b was idle
    for _ in range(50):
        q.push("b", object())
    served = collections.Counter(drain(q, 20))
    assert abs(served["a"] - served["b"]) <= 2  # shares, rather than b running 40 requests ahead


def test_fifo_order_within_a_tenant():
    q = WeightedFairQueue()
    for i in range(5):
        q.push("a", i)
    assert [q.pop()[1] for _ in range(5)] == [0, 1, 2, 3, 4]


def test_queue_depth_limit_and_memory_cleanup():
    q = WeightedFairQueue(max_depth_per_tenant=2)
    q.push("a", 1)
    q.push("a", 2)
    with pytest.raises(QueueFull):
        q.push("a", 3)
    drain(q)
    assert not q._last_finish and not q._depth  # no per-tenant state retained once idle


def test_invalid_config():
    with pytest.raises(ValueError):
        WeightedFairQueue({"a": 0})
    with pytest.raises(ValueError):
        WeightedFairQueue().push("a", 1, cost=0)


def test_token_bucket_refills_with_injected_clock():
    now = [0.0]
    b = TokenBucket(rate_per_s=2, burst=2, clock=lambda: now[0])
    assert b.allow() and b.allow() and not b.allow()
    now[0] = 0.5
    assert b.allow() and not b.allow()


def test_parse_weights():
    assert parse_weights("paid:3, free:1") == {"paid": 3.0, "free": 1.0}
    assert parse_weights("") == {}
    for bad in ("Bad!:1", "a:0", "a:-1"):
        with pytest.raises(ValueError):
            parse_weights(bad)


def run(coro):
    return asyncio.run(coro)


def test_api_validates_tenant_header_and_rate_limits():
    async def go():
        sched = Scheduler(policy="fifo", service_s=0, bucket_rate=0.001, bucket_burst=1)
        app = create_app(sched)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            missing = await c.get("/work")
            bad = await c.get("/work", headers={"X-Tenant-ID": "BAD TENANT"})
            ok = await c.get("/work", headers={"X-Tenant-ID": "a"})
            limited = await c.get("/work", headers={"X-Tenant-ID": "a"})
            other = await c.get("/work", headers={"X-Tenant-ID": "b"})
        await sched.close()
        return missing.status_code, bad.status_code, ok.status_code, limited.status_code, limited.headers.get("retry-after"), other.status_code

    assert run(go()) == (422, 400, 200, 429, "1", 200)


def test_before_after_small_tenants_are_much_faster_under_wfq():
    fifo = run(scenario("fifo", bucket_rate=1000))
    wfq = run(scenario("wfq"))
    for t in ("b", "c"):
        assert fifo[t]["done"] == wfq[t]["done"] == 10
        assert wfq[t]["p95"] < 0.6 * fifo[t]["p95"]
    assert wfq["a"]["done"] == 100  # work-conserving: the noisy tenant is delayed, never dropped
