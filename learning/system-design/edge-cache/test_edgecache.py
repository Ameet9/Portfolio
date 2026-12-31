import asyncio

import httpx
import pytest

from app import create_edge, create_origin
from edgecache import EdgeNode, Router, pick_edge


class Clock:
    def __init__(self): self.t = 1000.0
    def __call__(self): return self.t
    def advance(self, s): self.t += s


class Origin:
    """Fake origin: counts calls; a gate lets tests hold fetches open."""
    def __init__(self, gate=False):
        self.calls = []; self.version = 1; self.fail = False
        self.gate = asyncio.Event() if gate else None
        if self.gate is None: pass

    async def __call__(self, key):
        self.calls.append(key)
        if self.gate is not None:
            await self.gate.wait()
        if self.fail:
            raise RuntimeError("origin down")
        return {"id": key, "v": self.version}


# ------------------------------------------------------------ cache-aside basics
async def test_miss_then_hit_then_expiry_then_miss():
    clk, o = Clock(), Origin()
    e = EdgeNode("e", o, ttl=10, clock=clk)
    assert (await e.get("a"))[1] == "MISS"
    assert (await e.get("a"))[1] == "HIT"
    clk.advance(9.99); assert (await e.get("a"))[1] == "HIT"
    clk.advance(0.02); assert (await e.get("a"))[1] == "MISS"        # expired exactly past ttl
    assert o.calls == ["a", "a"]


async def test_ttl_boundary_is_exclusive():
    clk, o = Clock(), Origin()
    e = EdgeNode("e", o, ttl=10, clock=clk)
    await e.get("a"); clk.advance(10)
    assert (await e.get("a"))[1] == "MISS"                            # at t == expires_at the entry is no longer fresh


async def test_keys_are_independent():
    e = EdgeNode("e", Origin(), clock=Clock())
    await e.get("a"); assert (await e.get("b"))[1] == "MISS" and "a" in e and "b" in e and len(e) == 2


async def test_returns_origin_data_unchanged_and_serves_cached_copy_after_origin_changes():
    o = Origin(); e = EdgeNode("e", o, clock=Clock())
    d1, _ = await e.get("a"); o.version = 2
    d2, st = await e.get("a")
    assert d1 == d2 == {"id": "a", "v": 1} and st == "HIT"             # stale-by-design until TTL/purge


async def test_purge_forces_refetch_and_reports_whether_it_existed():
    o = Origin(); e = EdgeNode("e", o, clock=Clock())
    await e.get("a"); o.version = 2
    assert e.purge("a") is True and e.purge("a") is False and e.purge("never") is False
    d, st = await e.get("a")
    assert st == "MISS" and d["v"] == 2 and e.stats.purges == 1


async def test_purge_all():
    e = EdgeNode("e", Origin(), clock=Clock())
    await e.get("a"); await e.get("b")
    assert e.purge_all() == 2 and len(e) == 0


async def test_lru_eviction_bound():
    e = EdgeNode("e", Origin(), clock=Clock(), max_entries=2)
    await e.get("a"); await e.get("b"); await e.get("a")              # touch a -> b is now least recent
    await e.get("c")
    assert "a" in e and "c" in e and "b" not in e and len(e) == 2


def test_constructor_validation():
    for kw in ({"ttl": 0}, {"ttl": -1}, {"swr": -1}, {"max_entries": 0}):
        with pytest.raises(ValueError):
            EdgeNode("e", Origin(), **kw)


# ------------------------------------------------------------ stats
async def test_hit_ratio_and_latency_with_fake_clock():
    clk = Clock()
    async def slow(key):
        clk.advance(0.3); return key                                   # origin "takes" 0.3s of fake time
    e = EdgeNode("e", slow, ttl=100, clock=clk)
    await e.get("a")
    for _ in range(19): await e.get("a")
    s = e.stats
    assert (s.misses, s.hits, s.requests) == (1, 19, 20)
    assert s.hit_ratio == pytest.approx(0.95)
    assert s.avg_latency == pytest.approx(0.3 / 20)


async def test_empty_stats_are_zero_not_division_error():
    s = EdgeNode("e", Origin(), clock=Clock()).stats
    assert s.hit_ratio == 0.0 and s.avg_latency == 0.0 and s.requests == 0


# ------------------------------------------------------------ thundering herd
async def test_concurrent_misses_share_one_origin_fetch():
    o = Origin(gate=True); e = EdgeNode("e", o, clock=Clock())
    tasks = [asyncio.create_task(e.get("hot")) for _ in range(50)]
    await asyncio.sleep(0.01)
    assert o.calls == ["hot"]                                           # 50 requests, ONE origin call
    o.gate.set()
    res = await asyncio.gather(*tasks)
    assert sorted({st for _, st in res}) == ["COALESCED", "MISS"] and sum(st == "MISS" for _, st in res) == 1
    assert e.stats.origin_fetches == 1 and e.stats.coalesced == 49 and all(d == res[0][0] for d, _ in res)


async def test_origin_failure_reaches_every_waiter_and_is_not_cached():
    o = Origin(gate=True); o.fail = True; e = EdgeNode("e", o, clock=Clock())
    tasks = [asyncio.create_task(e.get("x")) for _ in range(5)]
    await asyncio.sleep(0.01); o.gate.set()
    res = await asyncio.gather(*tasks, return_exceptions=True)
    assert all(isinstance(r, RuntimeError) for r in res) and "x" not in e
    o.fail = False
    assert (await e.get("x"))[1] == "MISS"                              # recovers; inflight table was cleaned


async def test_cancelled_waiter_does_not_kill_the_shared_fetch():
    o = Origin(gate=True); e = EdgeNode("e", o, clock=Clock())
    leader = asyncio.create_task(e.get("k")); await asyncio.sleep(0)
    waiter = asyncio.create_task(e.get("k")); await asyncio.sleep(0.01)
    waiter.cancel()
    with pytest.raises(asyncio.CancelledError): await waiter
    o.gate.set()
    d, st = await leader
    assert st == "MISS" and d["id"] == "k"


# ------------------------------------------------------------ stale-while-revalidate
async def test_swr_serves_stale_instantly_then_refreshes_in_background():
    clk, o = Clock(), Origin(); e = EdgeNode("e", o, ttl=10, swr=30, clock=clk)
    await e.get("a"); o.version = 2; clk.advance(15)                    # 5s past expiry, inside the 30s stale window
    o.gate = asyncio.Event()
    d, st = await asyncio.wait_for(e.get("a"), 0.5)                      # must not wait for the (blocked) origin
    assert st == "STALE" and d["v"] == 1
    o.gate.set(); await e.drain()
    d, st = await e.get("a")
    assert st == "HIT" and d["v"] == 2 and e.stats.stale_hits == 1


async def test_swr_many_stale_requests_trigger_one_refresh():
    clk, o = Clock(), Origin(); e = EdgeNode("e", o, ttl=10, swr=30, clock=clk)
    await e.get("a"); clk.advance(15); o.gate = asyncio.Event()
    for _ in range(10): await e.get("a")
    o.gate.set(); await e.drain()
    assert o.calls == ["a", "a"] and e.stats.stale_hits == 10


async def test_swr_window_expires_into_a_blocking_miss():
    clk, o = Clock(), Origin(); e = EdgeNode("e", o, ttl=10, swr=30, clock=clk)
    await e.get("a"); clk.advance(41)                                    # past ttl + swr
    assert (await e.get("a"))[1] == "MISS"


async def test_swr_failed_refresh_keeps_serving_stale_and_retries_later():
    clk, o = Clock(), Origin(); e = EdgeNode("e", o, ttl=10, swr=30, clock=clk)
    await e.get("a"); clk.advance(15); o.fail = True
    assert (await e.get("a"))[1] == "STALE"; await e.drain()
    assert (await e.get("a"))[1] == "STALE"; await e.drain()             # old copy still served, no crash
    o.fail = False; await e.get("a"); await e.drain()
    assert (await e.get("a"))[1] == "HIT"


# ------------------------------------------------------------ routing
def test_pick_edge_is_stable_in_range_and_spread():
    assert all(0 <= pick_edge(f"user{i}", 3) < 3 for i in range(200))
    assert pick_edge("alice", 3) == pick_edge("alice", 3)
    counts = [0, 0, 0]
    for i in range(3000): counts[pick_edge(f"user{i}", 3)] += 1
    assert min(counts) > 800                                              # roughly even (expected 1000)
    with pytest.raises(ValueError): pick_edge("x", 0)
    with pytest.raises(ValueError): Router([])


def test_pick_edge_matches_known_value_across_processes():
    # md5-based so it is identical in every process/run (built-in hash() is salted); pinned value guards against swapping it out
    assert pick_edge("alice", 3) == int(__import__("hashlib").md5(b"alice").hexdigest(), 16) % 3


async def test_router_sticky_per_user_and_purge_broadcast():
    clk = Clock(); o = Origin()
    edges = [EdgeNode(f"e{i}", o, clock=clk) for i in range(3)]; r = Router(edges)
    names = {(await r.get("alice", "a"))[2] for _ in range(5)}
    assert len(names) == 1
    for u in ("u1", "u2", "u3", "u4", "u5", "u6"): await r.get(u, "a")   # warm several edges
    held = sum("a" in e for e in edges)
    assert held >= 2 and r.purge("a") == held and not any("a" in e for e in edges)


async def test_same_content_cached_independently_per_edge():
    o = Origin(); edges = [EdgeNode(f"e{i}", o, clock=Clock()) for i in range(2)]
    await edges[0].get("a"); await edges[1].get("a")
    assert o.calls == ["a", "a"]                                          # cold edge pays its own miss


# ------------------------------------------------------------ HTTP layer (in-process ASGI, no sockets)
@pytest.fixture
async def stack():
    origin = create_origin(delay=0)
    oc = httpx.AsyncClient(transport=httpx.ASGITransport(app=origin), base_url="http://origin")
    edge = create_edge("A", oc, ttl=30, admin_token="s3cret")
    ec = httpx.AsyncClient(transport=httpx.ASGITransport(app=edge), base_url="http://edge")
    yield origin, edge, ec
    await ec.aclose(); await oc.aclose()


async def test_http_hit_miss_headers_and_stats(stack):
    origin, edge, ec = stack
    r1 = (await ec.get("/content/42")).json(); r2 = (await ec.get("/content/42")).json()
    assert (r1["cache"], r2["cache"]) == ("MISS", "HIT") and r1["data"]["body"] == "content 42 v1" and r1["edge"] == "A"
    assert origin.state.requests == 1
    st = (await ec.get("/stats")).json()
    assert st["hits"] == 1 and st["misses"] == 1 and st["hit_ratio"] == 0.5


async def test_http_purge_requires_token_and_refetches(stack):
    origin, edge, ec = stack
    await ec.get("/content/7")
    assert (await ec.delete("/content/7")).status_code == 403
    assert (await ec.delete("/content/7", headers={"X-Admin-Token": "wrong"})).status_code == 403
    assert (await ec.get("/content/7")).json()["cache"] == "HIT"          # rejected purges changed nothing
    origin.state.version["7"] = 5
    ok = await ec.delete("/content/7", headers={"X-Admin-Token": "s3cret"})
    assert ok.json()["purged"] is True
    r = (await ec.get("/content/7")).json()
    assert r["cache"] == "MISS" and r["data"]["version"] == 5


async def test_http_rejects_bad_ids_without_touching_origin(stack):
    origin, edge, ec = stack
    for bad in ("a b", "x" * 65, "a;b", "a%00b", "..%2f..%2fetc"):
        assert (await ec.get(f"/content/{bad}")).status_code in (400, 404, 422)
    assert origin.state.requests == 0


async def test_http_origin_down_gives_502_not_500():
    class Down(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request): raise httpx.ConnectError("refused")
    edge = create_edge("A", httpx.AsyncClient(transport=Down(), base_url="http://origin"))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=edge), base_url="http://e") as ec:
        r = await ec.get("/content/1")
    assert r.status_code == 502 and "ConnectError" in r.json()["detail"]


async def test_http_coalescing_end_to_end(stack):
    origin, edge, ec = stack
    origin.state.requests = 0
    rs = await asyncio.gather(*[ec.get("/content/hot") for _ in range(30)])
    assert all(r.status_code == 200 for r in rs)
    assert origin.state.requests == 1


async def test_stale_hits_count_toward_hit_ratio():
    clk, o = Clock(), Origin(); e = EdgeNode("e", o, ttl=10, swr=30, clock=clk)
    await e.get("a"); clk.advance(15); await e.get("a"); await e.drain()
    assert (e.stats.misses, e.stats.stale_hits, e.stats.hit_ratio) == (1, 1, 0.5)
