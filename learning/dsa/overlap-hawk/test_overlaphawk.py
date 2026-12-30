import random

import pytest

from overlaphawk import IntervalTree, find_conflicts, merge_intervals


def overlaps(a, b):
    return a[0] <= b[1] and b[0] <= a[1]


def brute_all(items, q):
    return sorted(i for i in items if overlaps(i, q))


def build(items, seed=1):
    t = IntervalTree(seed=seed)
    for i in items:
        t.insert(*i)
    return t


def check_invariants(t):
    def walk(n):
        if n is None:
            return 0, float("-inf")
        sl, ml = walk(n.left)
        sr, mr = walk(n.right)
        assert n.size == 1 + sl + sr
        assert n.max_hi == max(n.hi, ml, mr)
        if n.left:
            assert (n.left.lo, n.left.hi) <= (n.lo, n.hi)
        if n.right:
            assert (n.lo, n.hi) <= (n.right.lo, n.right.hi)
        if n.left:
            assert n.prio >= n.left.prio
        if n.right:
            assert n.prio >= n.right.prio
        return n.size, n.max_hi
    walk(t._root)


def test_empty_tree():
    t = IntervalTree()
    assert len(t) == 0
    assert t.any_overlap(0, 10) is None
    assert t.all_overlaps(0, 10) == []
    assert list(t) == []
    assert t.height() == 0


def test_closed_intervals_touching_endpoints_overlap():
    t = build([(1, 3)])
    assert t.any_overlap(3, 5) == (1, 3)
    assert t.any_overlap(-2, 1) == (1, 3)
    assert t.any_overlap(4, 5) is None
    assert t.any_overlap(-5, 0) is None


def test_point_intervals_and_point_queries():
    t = build([(5, 5)])
    assert t.any_overlap(5, 5) == (5, 5)
    assert t.any_overlap(4, 4) is None
    assert t.any_overlap(6, 6) is None


def test_invalid_interval_rejected_everywhere():
    t = IntervalTree()
    for f in (t.insert, t.remove, t.any_overlap, t.all_overlaps):
        with pytest.raises(ValueError):
            f(5, 4)


def test_nested_and_containing_queries():
    t = build([(0, 100), (10, 20), (30, 40)])
    assert t.all_overlaps(15, 35) == [(0, 100), (10, 20), (30, 40)]
    assert t.all_overlaps(101, 200) == []
    assert t.all_overlaps(50, 60) == [(0, 100)]


def test_duplicates_are_kept_as_a_multiset():
    t = build([(1, 2), (1, 2), (1, 2)])
    assert len(t) == 3
    assert t.all_overlaps(1, 1) == [(1, 2)] * 3
    assert t.remove(1, 2) is True
    assert len(t) == 2
    assert t.all_overlaps(1, 1) == [(1, 2)] * 2


def test_remove_missing_returns_false_and_changes_nothing():
    t = build([(1, 5), (2, 6)])
    assert t.remove(1, 6) is False
    assert t.remove(9, 9) is False
    assert t.remove(1, 4) is False          # same start, different end
    assert len(t) == 2
    assert list(t) == [(1, 5), (2, 6)]


def test_remove_updates_max_so_it_stops_reporting_the_removed_interval():
    t = build([(0, 100), (10, 20)])
    assert t.any_overlap(50, 60) == (0, 100)
    t.remove(0, 100)
    assert t.any_overlap(50, 60) is None
    check_invariants(t)


def test_iteration_is_sorted():
    items = [(5, 6), (1, 9), (3, 3), (1, 2), (5, 5)]
    assert list(build(items)) == sorted(items)


def test_negative_coordinates():
    t = build([(-10, -5), (-3, 2)])
    assert t.all_overlaps(-6, -4) == [(-10, -5)]
    assert t.all_overlaps(-1, 0) == [(-3, 2)]


@pytest.mark.parametrize("seed", range(40))
def test_random_against_brute_force(seed):
    rng = random.Random(seed)
    items: list = []
    t = IntervalTree(seed=seed)
    for step in range(300):
        op = rng.random()
        if op < 0.55 or not items:
            lo = rng.randint(-50, 50)
            iv = (lo, lo + rng.randint(0, 25))
            items.append(iv)
            t.insert(*iv)
        elif op < 0.8:
            iv = rng.choice(items) if rng.random() < 0.8 else (rng.randint(-50, 50), rng.randint(51, 80))
            expected = iv in items
            if expected:
                items.remove(iv)
            assert t.remove(*iv) is expected
        else:
            lo = rng.randint(-60, 60)
            q = (lo, lo + rng.randint(0, 20))
            want = brute_all(items, q)
            assert t.all_overlaps(*q) == want
            got = t.any_overlap(*q)
            assert (got is None) == (not want)
            if got is not None:
                assert got in want
        assert len(t) == len(items)
    check_invariants(t)
    assert list(t) == sorted(items)


def test_any_overlap_never_misses_when_one_exists_adversarial():
    # one long interval hidden among many short ones to the left of the query
    items = [(i, i) for i in range(0, 200, 2)] + [(1, 150)]
    t = build(items, seed=3)
    for q in [(149, 149), (150, 150), (151, 151), (100, 101)]:
        assert (t.any_overlap(*q) is not None) == bool(brute_all(items, q))


def test_stays_balanced_on_sorted_input():
    t = IntervalTree(seed=7)
    for i in range(5000):
        t.insert(i, i + 1)                      # worst case for an unbalanced BST
    assert t.height() < 60                      # unbalanced would be 5000; log2(5000) ~ 12.3
    check_invariants(t)


def test_large_tree_no_recursion_error():
    t = IntervalTree(seed=1)
    for i in range(20000):
        t.insert(i, i)
    assert len(t.all_overlaps(0, 19999)) == 20000


def test_merge_intervals():
    assert merge_intervals([]) == []
    assert merge_intervals([(1, 3), (2, 6), (8, 10), (15, 18)]) == [(1, 6), (8, 10), (15, 18)]
    assert merge_intervals([(1, 4), (4, 5)]) == [(1, 5)]       # touching merges (closed)
    assert merge_intervals([(1, 10), (2, 3)]) == [(1, 10)]


def test_find_conflicts_matches_brute_force():
    rng = random.Random(5)
    ms = []
    for _ in range(80):
        lo = rng.randint(0, 200)
        ms.append((lo, lo + rng.randint(0, 15)))
    got = find_conflicts(ms)
    s = sorted(ms)
    want = sorted((s[i], s[j]) for i in range(len(s)) for j in range(i + 1, len(s)) if overlaps(s[i], s[j]))  # list, not set: duplicates count
    assert sorted((min(a, b), max(a, b)) for a, b in got) == want


def test_find_conflicts_no_meetings_or_none_overlapping():
    assert find_conflicts([]) == []
    assert find_conflicts([(9, 10), (11, 12)]) == []
    assert find_conflicts([(9, 10), (10, 11)]) == [((9, 10), (10, 11))]   # back-to-back at the same minute counts (closed)


def test_all_overlaps_prunes_subtrees():
    t = build([(i, i) for i in range(20000)], seed=2)
    assert t.all_overlaps(10000, 10000) == [(10000, 10000)]
    assert t.visited < 200, t.visited            # output-sensitive: ~ O(log n + k), not O(n)
    t.all_overlaps(-5, -1)
    assert t.visited < 200
    t.all_overlaps(30000, 30001)
    assert t.visited < 200
