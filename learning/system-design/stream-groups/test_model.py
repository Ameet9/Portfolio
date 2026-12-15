import collections

import pytest

from model import CommitFailed, Group, Topic, assign, murmur2, partition_for


# ---- the partitioner is Kafka's real one (vectors from Kafka's own UtilsTest) ----
@pytest.mark.parametrize("data,expected", [
    (b"21", -973932308),
    (b"foobar", -790332482),
    (b"a-little-bit-long-string", -985981536),
    (b"a-little-bit-longer-string", -1486304829),
    (b"lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8", -58897971),
    (b"abc", 479470107),
])
def test_murmur2_matches_kafka_test_vectors(data, expected):
    assert murmur2(data) == expected


def test_same_key_same_partition_and_in_range():
    for n in (1, 3, 12):
        for u in range(50):
            p = partition_for(f"user-{u}", n)
            assert 0 <= p < n and p == partition_for(f"user-{u}", n)


def test_keys_spread_over_partitions():
    counts = collections.Counter(partition_for(f"k{i}", 3) for i in range(3000))
    assert all(800 < c < 1200 for c in counts.values())


def test_log_is_append_only_with_per_partition_offsets():
    t = Topic("t", 2)
    recs = [t.append("a", i) for i in range(5)]
    assert [r.offset for r in recs] == [0, 1, 2, 3, 4] and len({r.partition for r in recs}) == 1
    with pytest.raises(ValueError):
        Topic("bad", 0)


# ---- assignors ----
def test_range_split_of_three_partitions():
    t = Topic("t", 3)
    g = Group(t, "g")
    g.join("A"); g.join("B")
    assert {m: c.assigned for m, c in g.members.items()} == {"A": [0, 1], "B": [2]}


def test_each_assignor_covers_every_partition_exactly_once():
    for strat in ("range", "roundrobin", "sticky"):
        for n_members in range(1, 9):
            for parts in (1, 3, 8, 13):
                a = assign(strat, [f"m{i}" for i in range(n_members)], parts, {})
                flat = sorted(p for ps in a.values() for p in ps)
                assert flat == list(range(parts)), (strat, n_members, parts)
                sizes = [len(v) for v in a.values()]
                assert max(sizes) - min(sizes) <= 1


def test_more_consumers_than_partitions_leaves_some_idle():
    t = Topic("t", 2)
    g = Group(t, "g")
    for m in "ABC":
        g.join(m)
    assert sorted(len(c.assigned) for c in g.members.values()) == [0, 1, 1]


def test_unknown_strategy_rejected():
    with pytest.raises(ValueError):
        assign("nope", ["a"], 3, {})


# ---- rebalancing ----
def test_leaving_member_hands_all_its_partitions_to_the_survivor():
    g = Group(Topic("t", 3), "g")
    g.join("A"); g.join("B")
    rb = g.leave("B")
    assert rb.assignment == {"A": [0, 1, 2]} and g.generation == 3


def test_joining_member_triggers_rebalance_and_generation_bump():
    g = Group(Topic("t", 3), "g")
    g.join("A")
    assert g.members["A"].assigned == [0, 1, 2]
    g.join("B"); g.join("C")
    assert sorted(len(c.assigned) for c in g.members.values()) == [1, 1, 1] and g.generation == 3


def test_cooperative_sticky_moves_and_stops_fewer_partitions_than_eager_range():
    results = {}
    for name, strat, coop in (("range", "range", False), ("sticky", "sticky", True)):
        g = Group(Topic("t", 6), name, strategy=strat, cooperative=coop)
        for m in "ABC":
            g.join(m)
        results[name] = g.leave("B")
    assert results["sticky"].moved <= results["range"].moved
    assert results["sticky"].stopped == results["sticky"].moved < results["range"].stopped == 6


def test_sticky_keeps_existing_ownership_when_a_member_joins():
    g = Group(Topic("t", 6), "g", strategy="sticky", cooperative=True)
    g.join("A"); g.join("B")
    before = {m: set(c.assigned) for m, c in g.members.items()}
    g.join("C")
    for m in "AB":
        assert set(g.members[m].assigned) <= before[m]       # nobody gained a partition they didn't have


# ---- ordering, delivery, offsets ----
def test_per_key_order_is_preserved_across_a_rebalance():
    t = Topic("t", 3)
    for i in range(300):
        t.append(f"user-{i % 7}", i)
    g = Group(t, "g")
    a, b = g.join("A"), g.join("B")
    seen: list = []
    for _ in range(4):
        for c in (a, b):
            r = c.poll(10); seen += r; c.commit()
    g.leave("B")
    while (r := a.poll(50)):
        seen += r; a.commit()
    by_key = collections.defaultdict(list)
    for r in seen:
        by_key[r.key].append(r.value)
    assert all(v == sorted(v) for v in by_key.values())
    assert sum(len(v) for v in by_key.values()) == 300 and len({(r.partition, r.offset) for r in seen}) == 300


def test_crash_before_commit_redelivers_uncommitted_records_at_least_once():
    t = Topic("t", 1)
    for i in range(10):
        t.append("k", i)
    g = Group(t, "g")
    a = g.join("A")
    first = a.poll(4); a.commit()
    lost = a.poll(3)                             # fetched, processed, never committed
    g.leave("A")
    b = g.join("B")
    again = b.poll(100)
    assert [r.value for r in first] == [0, 1, 2, 3]
    assert [r.value for r in again] == [4, 5, 6, 7, 8, 9]    # includes the 3 that A had already "seen"
    assert [r.value for r in lost] == [4, 5, 6]


def test_zombie_commit_from_a_stale_generation_is_rejected():
    t = Topic("t", 2)
    g = Group(t, "g")
    a = g.join("A")
    g.join("B")                                   # rebalance: A is now generation-1 behind
    a.generation = 1                              # a consumer that missed the rebalance
    with pytest.raises(CommitFailed):
        a.commit()
    g.leave("A")
    with pytest.raises(CommitFailed):
        a.commit()                                # removed member can't commit either


def test_two_groups_each_get_every_message_but_split_within_a_group():
    t = Topic("t", 3)
    for i in range(90):
        t.append(f"k{i}", i)
    g1, g2 = Group(t, "g1"), Group(t, "g2")
    a, b = g1.join("A"), g1.join("B")
    x = g2.join("X")
    got1 = a.poll(1000) + b.poll(1000)
    got2 = x.poll(1000)
    assert len(got1) == len(got2) == 90                       # fan-out across groups
    assert not ({(r.partition, r.offset) for r in a.poll(1)} & {(r.partition, r.offset) for r in b.poll(1)})
    assert sum(len(t.logs[p]) for p in range(3)) == 90        # reading deleted nothing (retention)


def test_lag_shrinks_as_commits_advance_and_grows_with_new_records():
    t = Topic("t", 1)
    for i in range(10):
        t.append("k", i)
    g = Group(t, "g")
    c = g.join("A")
    assert g.lag() == {0: 10}
    c.poll(4); c.commit()
    assert g.lag() == {0: 6}
    t.append("k", 10)
    assert g.lag() == {0: 7}


def test_new_group_can_replay_from_earliest_or_start_at_latest():
    t = Topic("t", 1)
    for i in range(5):
        t.append("k", i)
    assert len(Group(t, "e", auto_offset_reset="earliest").join("A").poll(100)) == 5
    assert Group(t, "l", auto_offset_reset="latest").join("A").poll(100) == []
    with pytest.raises(ValueError):
        Group(t, "x", auto_offset_reset="bogus")


def test_duplicate_member_id_rejected():
    g = Group(Topic("t", 1), "g")
    g.join("A")
    with pytest.raises(ValueError):
        g.join("A")
