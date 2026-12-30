import random

import pytest

from rangescope import SegmentTree, SparseTable, brute_range_min


def rand_arr(rng, n, lo=-50, hi=50):
    return [rng.randint(lo, hi) for _ in range(n)]


def test_hand_worked_example():
    a = [5, 2, 8, 6, 3, 7, 1, 4]
    st = SparseTable(a)
    assert st.table[0] == a and st.table[1] == [2, 2, 6, 3, 3, 1, 1] and st.table[2] == [2, 2, 3, 1, 1]
    assert st.query(1, 4) == 2             # length 4: k=2, blocks [1..4] and [1..4]
    assert st.query(2, 6) == 1             # length 5: k=2, blocks [2..5] and [3..6] overlap on [3..5]
    assert st.query(0, 7) == 1 and st.query(3, 3) == 6


def test_matches_brute_force_on_every_range_of_small_arrays():
    rng = random.Random(1)
    for n in range(1, 30):
        a = rand_arr(rng, n)
        st, seg = SparseTable(a), SegmentTree(a)
        for l in range(n):
            for r in range(l, n):
                want = brute_range_min(a, l, r)
                assert st.query(l, r) == want == seg.query(l, r)


def test_matches_brute_force_on_random_queries_of_large_arrays():
    rng = random.Random(2)
    a = rand_arr(rng, 5000, -10**6, 10**6)
    st = SparseTable(a)
    for _ in range(3000):
        l = rng.randrange(5000); r = rng.randrange(l, 5000)
        assert st.query(l, r) == brute_range_min(a, l, r)


def test_floats_negatives_and_duplicates():
    a = [0.5, -1.25, -1.25, 3.0, 0.0]
    st = SparseTable(a)
    assert st.query(0, 4) == -1.25 and st.query(3, 4) == 0.0
    assert SparseTable([7, 7, 7, 7]).query(0, 3) == 7


def test_single_element_and_powers_of_two_lengths():
    assert SparseTable([42]).query(0, 0) == 42
    for n in (1, 2, 3, 4, 7, 8, 9, 16, 17):
        a = list(range(n, 0, -1))
        st = SparseTable(a)
        assert st.query(0, n - 1) == 1 and len(st.table) == n.bit_length()


def test_works_for_other_idempotent_operations_but_not_sum():
    a = [3, 9, 4, 7, 1, 8, 5]
    mx = SparseTable(a, op=max)
    assert mx.query(1, 5) == 9 and mx.query(4, 6) == 8
    sm = SparseTable(a, op=lambda x, y: x + y)           # NOT idempotent: overlap double counts
    assert sm.query(0, 4) != sum(a[:5])                  # length 5: blocks overlap, so the answer is wrong


def test_table_size_is_n_log_n():
    n = 1000
    st = SparseTable(list(range(n)))
    assert len(st.table) == n.bit_length()
    assert st.cells < n * n.bit_length()


def test_segment_tree_updates_and_sparse_table_goes_stale():
    rng = random.Random(3)
    a = rand_arr(rng, 200)
    seg, st = SegmentTree(a), SparseTable(a)
    for _ in range(500):
        i = rng.randrange(200); v = rng.randint(-100, 100)
        a[i] = v; seg.update(i, v)
        l = rng.randrange(200); r = rng.randrange(l, 200)
        assert seg.query(l, r) == brute_range_min(a, l, r)
    stale = [(l, r) for l in range(0, 200, 7) for r in range(l, 200, 11) if st.query(l, r) != brute_range_min(a, l, r)]
    assert stale                                          # the static table now returns wrong answers
    assert SparseTable(a).query(0, 199) == min(a)          # only a full rebuild fixes it


def test_query_index_finds_a_minimum_position():
    a = [4, 1, 7, 1, 9]
    st = SparseTable(a)
    assert a[st.query_index(0, 4)] == 1 and st.query_index(2, 4) == 3


@pytest.mark.parametrize("l,r", [(-1, 3), (0, 10), (3, 2), (5, 5)])
def test_bad_ranges(l, r):
    st = SparseTable([1, 2, 3, 4, 5])
    for q in (st.query, SegmentTree([1, 2, 3, 4, 5]).query, lambda a, b: brute_range_min([1, 2, 3, 4, 5], a, b)):
        with pytest.raises(IndexError):
            q(l, r)


def test_bad_input():
    for bad in ([], [1, "x"], [1, float("nan")], [True], None):
        with pytest.raises((ValueError, TypeError)):
            SparseTable(bad)  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        SparseTable([1, 2]).query(0.5, 1)  # type: ignore[arg-type]
