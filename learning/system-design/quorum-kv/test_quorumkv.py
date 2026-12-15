import itertools
import random

import pytest

from quorumkv import Cluster, Node, QuorumNotReached


def fresh(**kw): return Cluster(5, seed=kw.pop("seed", 1), **kw)


# ---------- placement ----------
def test_replicas_are_n_distinct_consecutive_nodes_and_stable():
    c = fresh()
    for key in ("a", "b", "user:42", "x" * 50):
        reps = [n.id for n in c.replicas(key, 3)]
        assert len(set(reps)) == 3 and reps == [n.id for n in c.replicas(key, 3)]
        assert reps[1] == (reps[0] + 1) % 5 and reps[2] == (reps[0] + 2) % 5            # clockwise, wrapping
    starts = {c.replicas(f"k{i}", 1)[0].id for i in range(200)}
    assert starts == {0, 1, 2, 3, 4}                                                   # keys spread over every node
    with pytest.raises(ValueError):
        c.replicas("a", 0)
    with pytest.raises(ValueError):
        c.replicas("a", 6)


# ---------- node ----------
def test_node_applies_only_due_writes_and_last_write_wins_regardless_of_arrival_order():
    n = Node(0)
    n.pending = [(5.0, "k", 20.0, "new"), (9.0, "k", 10.0, "old-but-arrives-late")]
    n.apply_due(4.9); assert n.store == {}
    n.apply_due(6.0); assert n.store["k"] == (20.0, "new")
    n.apply_due(10.0); assert n.store["k"] == (20.0, "new")                          # the older write cannot overwrite it


# ---------- write path ----------
def test_write_is_acknowledged_at_the_w_th_ack_while_other_replicas_apply_later():
    c = fresh()
    res = c.put("k", "v", n=5, w=2)
    assert len(res.acked_by) == 2
    reps = c.replicas("k", 5)
    arrivals = sorted(p[0] for node in reps for p in node.pending)
    assert res.latency_ms == pytest.approx(arrivals[1])                              # 2nd fastest ack
    still_missing = [node for node in reps if node.pending and node.pending[0][0] > c.now]
    assert still_missing                                                             # replication to the rest is still in flight


def test_quorum_not_reached_fails_loudly_and_names_the_numbers():
    c = fresh(); c.kill(0, 1, 2)
    with pytest.raises(QuorumNotReached) as e:
        c.put("k", "v", n=5, w=3)
    assert e.value.needed == 3 and e.value.alive == 2 and "need 3" in str(e.value)


def test_a_failed_write_can_still_become_visible_later():
    """The subtle truth the brief's 'reject rather than risk inconsistency' glosses over: the alive replicas already
    received the write, so 'failed' means 'not acknowledged', not 'did not happen'."""
    c = fresh(); c.kill(0, 1, 2)
    with pytest.raises(QuorumNotReached):
        c.put("k", "ghost", n=5, w=4)
    c.revive(0, 1, 2); c.advance(100)
    assert c.get("k", 5, 5).value == "ghost"


def test_parameter_validation():
    c = fresh()
    for n, w in ((3, 0), (3, 4)):
        with pytest.raises(ValueError):
            c.put("k", "v", n=n, w=w)
    with pytest.raises(ValueError):
        c.get("k", 3, 4)
    with pytest.raises(ValueError):
        c.advance(-1)


# ---------- read path ----------
def test_read_returns_the_newest_of_the_replies_and_none_for_unknown_keys():
    c = fresh()
    assert c.get("missing", 3, 2).value is None
    c.put("k", "v1", 3, 3); c.put("k", "v2", 3, 3)
    r = c.get("k", 3, 3)
    assert r.value == "v2" and len(r.responders) == 3


def test_read_needs_r_alive_replicas():
    c = fresh(); c.put("k", "v", 3, 3)
    for node in c.replicas("k", 3)[:2]: node.alive = False
    with pytest.raises(QuorumNotReached):
        c.get("k", 3, 2)
    assert c.get("k", 3, 1).value == "v"


def test_read_repair_heals_stale_replicas():
    c = fresh(read_repair=True)
    c.put("k", "v", n=3, w=1)
    reps = c.replicas("k", 3)
    c.advance(0)                                                                     # some replicas may still lack the write
    r = c.get("k", 3, 3)
    assert r.value == "v"
    c.advance(200)
    for node in reps:
        node.apply_due(c.now)
        assert node.store["k"][1] == "v"                                             # every replica converged
    assert isinstance(r.repaired, tuple)


# ---------- the theory, tested ----------
def stale_reads(n, w, r, trials=400, dead=(), seed=0, gap=0.0):
    c = Cluster(5, seed=seed)
    c.kill(*dead)
    rng = random.Random(seed); stale = ok = 0; latest = {}
    for i in range(trials):
        key = f"k{rng.randrange(8)}"
        try:
            res = c.put(key, str(i), n, w)
        except QuorumNotReached:
            continue
        latest[key] = res.timestamp
        c.advance(gap)
        try:
            rd = c.get(key, n, r)
        except QuorumNotReached:
            continue
        ok += 1
        stale += rd.timestamp is None or rd.timestamp < latest[key]
    return stale, ok


@pytest.mark.parametrize("n", [1, 2, 3, 4, 5])
def test_w_plus_r_greater_than_n_never_returns_a_stale_read(n):
    for w, r in itertools.product(range(1, n + 1), repeat=2):
        if w + r > n:
            for seed in range(4):
                stale, ok = stale_reads(n, w, r, seed=seed)
                assert ok > 0 and stale == 0, (n, w, r, seed)


def test_w_plus_r_greater_than_n_holds_even_with_dead_nodes_whenever_the_operations_succeed():
    for dead in [(0,), (4,), (1, 3)]:
        for w, r in ((3, 3), (4, 2), (2, 4)):
            stale, ok = stale_reads(5, w, r, dead=dead, seed=3)
            assert stale == 0, (dead, w, r)


def test_w_plus_r_not_greater_than_n_does_produce_stale_reads():
    stale, ok = stale_reads(5, 1, 1, trials=800)
    assert ok > 0 and stale > 0
    stale2, _ = stale_reads(5, 2, 2, trials=800)                                     # 4 <= 5 also not safe
    assert stale2 > 0


def test_the_stale_window_closes_as_replication_catches_up():
    rates = [stale_reads(5, 1, 1, trials=800, gap=g)[0] for g in (0, 5, 50)]
    assert rates[0] > rates[1] >= rates[2] == 0                                       # eventual consistency, observed


# ---------- last-write-wins and clock skew ----------
def test_last_write_wins_loses_a_later_write_when_the_coordinator_clock_is_behind():
    c = fresh()
    c.advance(1000)
    c.put("cart", "from-server-with-good-clock", 3, 3)                              # real time ~1000
    c.advance(20)
    c.put("cart", "newer-but-from-a-slow-clock", 3, 3, clock_skew_ms=-500)          # really later, but stamped ~520
    c.advance(100)
    assert c.get("cart", 3, 3).value == "from-server-with-good-clock"               # the acked, newer write was silently dropped


def test_equal_timestamps_resolve_deterministically_by_keeping_the_first_applied():
    n = Node(0)
    n.pending = [(1.0, "k", 5.0, "first"), (2.0, "k", 5.0, "second")]
    n.apply_due(3.0)
    assert n.store["k"] == (5.0, "first")
