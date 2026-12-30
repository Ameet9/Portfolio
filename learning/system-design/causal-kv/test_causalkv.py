import itertools
import json
import random

import httpx
import pytest

from app import create_app
from causalkv import (InvalidInput, Order, Store, Version, compare, merge, reduce_versions,
                      union_carts, validate_clock)


# ---- vector clock algebra --------------------------------------------------
def test_compare_four_outcomes():
    assert compare({"a": 1}, {"a": 2}) == Order.BEFORE
    assert compare({"a": 2}, {"a": 1}) == Order.AFTER
    assert compare({"a": 1, "b": 2}, {"a": 1, "b": 2}) == Order.EQUAL
    assert compare({"a": 1}, {"b": 1}) == Order.CONCURRENT
    assert compare({"a": 2, "b": 1}, {"a": 1, "b": 2}) == Order.CONCURRENT


def test_missing_entries_count_as_zero_and_empty_is_before_everything():
    assert compare({}, {}) == Order.EQUAL
    assert compare({}, {"a": 1}) == Order.BEFORE
    assert compare({"a": 1}, {"a": 1, "b": 0}) == Order.EQUAL


def test_compare_is_antisymmetric_on_random_clocks():
    rng = random.Random(1)
    flip = {Order.BEFORE: Order.AFTER, Order.AFTER: Order.BEFORE, Order.EQUAL: Order.EQUAL, Order.CONCURRENT: Order.CONCURRENT}
    for _ in range(2000):
        a = {n: rng.randint(0, 3) for n in "abc" if rng.random() < .7}
        b = {n: rng.randint(0, 3) for n in "abc" if rng.random() < .7}
        assert compare(a, b) == flip[compare(b, a)]


def test_merge_is_the_least_upper_bound():
    a, b = {"a": 3, "b": 1}, {"a": 1, "b": 2, "c": 5}
    m = merge(a, b)
    assert m == {"a": 3, "b": 2, "c": 5}
    assert compare(a, m) in (Order.BEFORE, Order.EQUAL) and compare(b, m) in (Order.BEFORE, Order.EQUAL)


@pytest.mark.parametrize("bad", ["x", [1], {"a": -1}, {"a": 1.5}, {"a": True}, {"bad id!": 1}, {"a": "1"}, {str(i): 1 for i in range(40)}])
def test_clock_validation(bad):
    with pytest.raises(InvalidInput):
        validate_clock(bad)


# ---- single node semantics --------------------------------------------------
def test_sequential_writes_replace_each_other_no_siblings():
    s = Store("a")
    s.put("k", 1)
    versions, ctx = s.get("k")
    s.put("k", 2, ctx)
    versions, ctx = s.get("k")
    assert [v.value for v in versions] == [2] and ctx == {"a": 2}


def test_blind_writes_to_one_node_do_not_collide():
    s = Store("a")
    c1 = s.put("k", "x"); c2 = s.put("k", "y")           # second write never read the first
    assert c1 == {"a": 1} and c2 == {"a": 2}             # own counter always moves forward
    versions, _ = s.get("k")
    assert [v.value for v in versions] == ["y"]          # a:2 dominates a:1 even without context


def test_stale_context_on_different_nodes_makes_a_sibling():
    a, b = Store("a"), Store("b")
    a.put("k", "base"); b.receive("k", a.get("k")[0])
    _, ctx0 = a.get("k")
    a.put("k", "alice", ctx0)                            # alice and bob both read "base" ...
    b.put("k", "bob", ctx0)                              # ... and write through different nodes, unaware of each other
    b.receive("k", a.get("k")[0])
    assert sorted(v.value for v in b.get("k")[0]) == ["alice", "bob"]


def test_KNOWN_LIMITATION_same_coordinator_concurrent_writes_are_falsely_ordered():
    """Plain per-node vector clocks cannot tell two clients apart when both write through the SAME node:
    the node hands out a(2) then a(3) and the later one dominates, silently dropping the first even though
    bob never saw alice's write. Riak solved this with dotted version vectors (or per-client ids)."""
    s = Store("a")
    s.put("k", "base")
    _, ctx0 = s.get("k")
    s.put("k", "alice", ctx0)
    s.put("k", "bob", ctx0)
    assert [v.value for v in s.get("k")[0]] == ["bob"]      # alice's concurrent write is lost


# ---- the Dynamo shopping-cart scenario --------------------------------------
def cluster():
    return {n: Store(n) for n in "abc"}


def sync(src: Store, dst: Store):
    for k, vs in src.snapshot().items():
        dst.receive(k, vs)


def test_split_brain_cart_is_detected_and_resolved():
    n = cluster()
    n["a"].put("cart", ["milk"])                          # client 1 -> node a
    n["b"].put("cart", ["eggs"])                          # client 2 -> node b, before replication
    sync(n["a"], n["c"]); sync(n["b"], n["c"])            # both writes reach node c
    versions, ctx = n["c"].get("cart")
    assert len(versions) == 2
    assert compare(versions[0].vc, versions[1].vc) == Order.CONCURRENT
    merged = union_carts(versions)
    assert merged == ["eggs", "milk"]
    n["c"].put("cart", merged, ctx)                       # resolution write carries the merged context
    final, _ = n["c"].get("cart")
    assert len(final) == 1 and final[0].value == ["eggs", "milk"]
    for old in versions:
        assert compare(old.vc, final[0].vc) == Order.BEFORE   # the resolution dominates both originals


def test_resolution_propagates_and_replicas_converge():
    n = cluster()
    n["a"].put("cart", ["milk"]); n["b"].put("cart", ["eggs"])
    for x, y in itertools.permutations("abc", 2):
        sync(n[x], n[y])
    versions, ctx = n["a"].get("cart")
    n["a"].put("cart", union_carts(versions), ctx)
    for x, y in itertools.permutations("abc", 2):
        sync(n[x], n[y])
    snaps = [json.dumps({k: [v.to_json() for v in vs] for k, vs in n[x].snapshot().items()}, sort_keys=True) for x in "abc"]
    assert len(set(snaps)) == 1 and len(n["c"].get("cart")[0]) == 1


def test_last_write_wins_would_have_lost_an_item():
    """The failure this design avoids: pick the later wall-clock write and drop the other."""
    n = cluster()
    n["a"].put("cart", ["milk"]); n["b"].put("cart", ["eggs"])
    sync(n["a"], n["c"]); sync(n["b"], n["c"])
    lww = max((v for v in n["c"].get("cart")[0]), key=lambda v: v.value)    # arbitrary "winner"
    assert len(lww.value) == 1                                              # one item silently gone
    assert set(union_carts(n["c"].get("cart")[0])) == {"milk", "eggs"}      # siblings kept both


# ---- replication algebra ----------------------------------------------------
def test_reduce_versions_is_idempotent_commutative_associative():
    rng = random.Random(3)
    def rv():
        return Version.of(rng.choice("xyz"), {n: rng.randint(0, 3) for n in "abc" if rng.random() < .6})
    for _ in range(300):
        A, B, C = ([rv() for _ in range(rng.randint(0, 4))] for _ in range(3))
        assert reduce_versions(A + A) == reduce_versions(A)
        assert reduce_versions(A + B) == reduce_versions(B + A)
        assert reduce_versions(reduce_versions(A + B) + C) == reduce_versions(A + reduce_versions(B + C))


def test_random_histories_converge_and_lose_nothing_that_was_not_overwritten():
    """Oracle: after full sync every replica holds exactly the maximal (not dominated) versions ever written."""
    rng = random.Random(9)
    for _ in range(150):
        nodes = cluster()
        written: list[Version] = []
        for _ in range(rng.randint(3, 25)):
            op = rng.random()
            name = rng.choice("abc")
            if op < .6:
                node = nodes[name]
                versions, ctx = node.get("k")
                use_ctx = ctx if rng.random() < .5 else None            # sometimes a blind/stale write
                val = rng.randint(0, 10_000)
                clock = node.put("k", val, use_ctx)
                written.append(Version.of(val, clock))
            else:
                src, dst = rng.sample("abc", 2)
                sync(nodes[src], nodes[dst])
        for x, y in itertools.permutations("abc", 2):
            sync(nodes[x], nodes[y])
        for x, y in itertools.permutations("abc", 2):
            sync(nodes[x], nodes[y])
        expected = {(v.clock, v.value) for v in reduce_versions(written)}
        for name in "abc":
            got = {(v.clock, v.value) for v in nodes[name].get("k")[0]} if "k" in nodes[name].data else set()
            assert got == expected


def test_equal_clocks_with_different_values_do_not_annihilate():
    a = Version.of("x", {"a": 1, "c": 0}); b = Version.of("y", {"a": 1})
    out = reduce_versions([a, b])
    assert len(out) == 1 and out[0].value == "y"               # deterministic tie-break, nothing vanishes
    assert reduce_versions([b, a]) == out


def test_input_limits():
    s = Store("a")
    for bad in ("", "has space", "x" * 200):
        with pytest.raises(InvalidInput):
            s.put(bad, 1)
    with pytest.raises(InvalidInput):
        s.put("k", "x" * 20_000)
    with pytest.raises(InvalidInput):
        Store("bad node")
    for i in range(20):                                    # bound the sibling explosion
        s.put("k", i, {})
    # blind writes through one node dominate each other, so this stays at one version:
    assert len(s.get("k")[0]) == 1


def test_sibling_explosion_is_bounded():
    s = Store("a")
    s.put("k", 0)
    versions = [Version.of(i, {f"n{i}": 1}) for i in range(25)]     # 25 mutually concurrent writers
    with pytest.raises(InvalidInput):
        s.receive("k", versions)


# ---- HTTP layer ---------------------------------------------------------------
TOKEN = "cluster-token-0123456789"
H = {"Authorization": f"Bearer {TOKEN}"}


def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://n")


async def test_http_split_brain_end_to_end():
    A, B, C = (create_app(n, TOKEN) for n in "abc")
    async with client(A) as a, client(B) as b, client(C) as c:
        assert (await a.put("/keys/cart", json={"value": ["milk"]}, headers=H)).json()["clock"] == {"a": 1}
        assert (await b.put("/keys/cart", json={"value": ["eggs"]}, headers=H)).json()["clock"] == {"b": 1}
        for src in (a, b):                                           # replicate both to c
            dump = (await src.get("/replicate", headers=H)).json()
            assert (await c.post("/replicate", json=dump, headers=H)).status_code == 200
        got = (await c.get("/keys/cart", headers=H)).json()
        assert got["conflict"] is True and len(got["versions"]) == 2 and got["context"] == {"a": 1, "b": 1}
        merged = sorted({i for v in got["versions"] for i in v["value"]})
        r = (await c.put("/keys/cart", json={"value": merged, "context": got["context"]}, headers=H)).json()
        assert r["clock"] == {"a": 1, "b": 1, "c": 1}
        final = (await c.get("/keys/cart", headers=H)).json()
        assert final["conflict"] is False and final["versions"][0]["value"] == ["eggs", "milk"]


async def test_http_auth_and_validation():
    app = create_app("a", TOKEN)
    async with client(app) as c:
        for h in ({}, {"Authorization": "Bearer nope"}, {"Authorization": TOKEN}):
            assert (await c.get("/keys/k", headers=h)).status_code == 401
            assert (await c.put("/keys/k", json={"value": 1}, headers=h)).status_code == 401
            assert (await c.get("/replicate", headers=h)).status_code == 401
            assert (await c.post("/replicate", json={"versions": {}}, headers=h)).status_code == 401
        assert (await c.put("/keys/bad key!", json={"value": 1}, headers=H)).status_code in (404, 422)
        assert (await c.put("/keys/k", json={"value": 1, "context": {"a": -5}}, headers=H)).status_code == 422
        assert (await c.post("/replicate", json={"versions": {"k": [{"value": 1, "clock": {"x y": 1}}]}}, headers=H)).status_code == 422


def test_weak_token_refused():
    with pytest.raises(ValueError):
        create_app("a", "short")
