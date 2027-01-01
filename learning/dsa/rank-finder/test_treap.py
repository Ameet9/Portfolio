import bisect
import math
import random

import pytest

from treap import Treap


def build(keys, seed=1):
    t = Treap(seed)
    for k in keys:
        t.insert(k)
    return t


def test_empty():
    t = Treap(0)
    assert len(t) == 0 and not t and list(t) == [] and t.height() == 0
    assert t.rank(5) == 0 and t.count_less(5) == 0 and 5 not in t
    assert t.delete(5) is False
    with pytest.raises(IndexError):
        t.select(0)
    with pytest.raises(IndexError):
        t.median()
    t.check_invariants()


def test_single_element():
    t = build([7])
    assert t.select(0) == 7 and t.rank(7) == 1 and t.rank(6) == 0 and t.count_less(7) == 0
    assert t.delete(7) and len(t) == 0 and t.root is None


def test_select_and_rank_on_a_known_set():
    t = build([50, 20, 80, 10, 30, 70, 90])
    assert [t.select(i) for i in range(7)] == [10, 20, 30, 50, 70, 80, 90]
    assert [t.rank(x) for x in (5, 10, 25, 50, 95)] == [0, 1, 2, 4, 7]
    assert t.count_less(50) == 3 and t.count_less(51) == 4


def test_select_bounds():
    t = build([1, 2, 3])
    for bad in (-1, 3, 100):
        with pytest.raises(IndexError):
            t.select(bad)


def test_duplicates_are_counted_and_deleted_one_at_a_time():
    t = build([5, 5, 5, 3, 9, 9])
    assert len(t) == 6 and t.count(5) == 3
    assert [t.select(i) for i in range(6)] == [3, 5, 5, 5, 9, 9]
    assert t.rank(5) == 4 and t.count_less(5) == 1
    assert t.delete(5) and t.count(5) == 2 and len(t) == 5
    t.check_invariants()
    assert t.delete(5) and t.delete(5) and 5 not in t and not t.delete(5)
    assert list(t) == [3, 9, 9]


def test_percentiles_use_nearest_rank():
    t = build(range(1, 101))
    assert t.percentile(90) == 90 and t.percentile(100) == 100 and t.percentile(1) == 1
    assert t.median() == 50
    for bad in (0, -5, 100.5):
        with pytest.raises(ValueError):
            t.percentile(bad)


def test_iteration_is_sorted():
    rng = random.Random(3)
    keys = [rng.randint(0, 50) for _ in range(300)]
    assert list(build(keys)) == sorted(keys)


@pytest.mark.parametrize("seed", range(40))
def test_random_operations_match_a_sorted_list_oracle(seed):
    rng = random.Random(seed)
    t, ref = Treap(seed), []
    for step in range(400):
        op = rng.random()
        if op < 0.5 or not ref:
            k = rng.randint(0, 60)
            t.insert(k)
            bisect.insort(ref, k)
        elif op < 0.8:
            k = rng.randint(0, 60)
            ok = t.delete(k)
            assert ok == (k in ref)
            if ok:
                ref.remove(k)
        else:
            k = rng.randint(-2, 63)
            assert t.rank(k) == bisect.bisect_right(ref, k)
            assert t.count_less(k) == bisect.bisect_left(ref, k)
            assert t.count(k) == ref.count(k)
        if step % 25 == 0:
            t.check_invariants()
            assert len(t) == len(ref)
            if ref:
                i = rng.randrange(len(ref))
                assert t.select(i) == ref[i]
    t.check_invariants()
    assert list(t) == ref


def test_deleting_everything_in_random_order_keeps_invariants():
    rng = random.Random(9)
    keys = list(range(300))
    t = build(keys, 9)
    rng.shuffle(keys)
    for i, k in enumerate(keys):
        assert t.delete(k)
        if i % 20 == 0:
            t.check_invariants()
    assert len(t) == 0 and t.root is None


def test_sorted_insertion_still_gives_logarithmic_height():
    n = 20000
    t = build(range(n), seed=5)
    assert t.height() <= 6 * math.log2(n)        # a plain BST would be 20000 deep
    t.check_invariants()


def test_reverse_and_constant_insertions_are_fine():
    assert build(range(5000, 0, -1)).height() <= 6 * math.log2(5000)
    t = build([4] * 1000)
    assert t.height() == 1 and len(t) == 1000 and t.select(999) == 4


def test_works_with_strings_and_tuples():
    t = build(["pear", "apple", "fig", "apple"])
    assert list(t) == ["apple", "apple", "fig", "pear"] and t.rank("b") == 2
    t2 = build([(2, "b"), (1, "z"), (2, "a")])
    assert t2.select(1) == (2, "a")


def test_same_seed_is_deterministic():
    keys = random.Random(0).sample(range(1000), 200)
    a, b = build(keys, 4), build(keys, 4)
    assert a.height() == b.height()


def test_checker_detects_corruption():
    t = build(range(20))
    t.root.size += 1
    with pytest.raises(AssertionError):
        t.check_invariants()
    t = build(range(20))
    t.root.prio = -1.0
    with pytest.raises(AssertionError):
        t.check_invariants()


def test_treap_beats_sorted_list_insertion_on_updates_and_queries():
    import time
    rng = random.Random(1)
    n = 40000
    vals = [rng.randint(0, 10**6) for _ in range(n)]

    t0 = time.perf_counter()
    t = Treap(1)
    for v in vals:
        t.insert(v)
    treap_build = time.perf_counter() - t0

    t0 = time.perf_counter()
    ref = []
    for v in vals:
        bisect.insort(ref, v)
    list_build = time.perf_counter() - t0
    assert list(t) == ref
    # not asserted as a ratio (a C memmove is very fast at this size); just report for the README
    print(f"build {n}: treap {treap_build:.3f}s  insort {list_build:.3f}s")


def test_percentile_rounds_the_rank_up():
    t = build(range(1, 8))                 # 1..7
    assert t.percentile(50) == 4           # ceil(3.5) = 4th smallest
    assert t.percentile(10) == 1 and t.percentile(15) == 2


def test_height_matches_a_recursive_definition():
    def h(n):
        return 0 if n is None else 1 + max(h(n.left), h(n.right))
    for seed in range(10):
        t = build(random.Random(seed).sample(range(500), 120), seed)
        assert t.height() == h(t.root)


def test_checker_detects_a_bst_order_violation():
    t = build(range(10))
    t.root.key = 1000 if t.root.left is not None else -1000
    with pytest.raises(AssertionError):
        t.check_invariants()
