import math
import random

import pytest

from closestpair import Stats, closest_pair, closest_pair_brute


def pts(seed, n, lo=0, hi=1000, integer=False):
    r = random.Random(seed)
    return [(r.randint(lo, hi), r.randint(lo, hi)) if integer else (r.uniform(lo, hi), r.uniform(lo, hi)) for _ in range(n)]


def test_known_small_cases():
    assert closest_pair([(0, 0), (3, 4)])[0] == 5.0
    d, (p, q) = closest_pair([(0, 0), (10, 10), (10, 11), (50, 50)])
    assert d == 1.0 and {p, q} == {(10, 10), (10, 11)}


def test_fewer_than_two_points_rejected():
    for f in (closest_pair, closest_pair_brute):
        with pytest.raises(ValueError): f([])
        with pytest.raises(ValueError): f([(1, 1)])


def test_duplicate_points_give_zero():
    d, (p, q) = closest_pair([(5, 5), (1, 1), (5, 5), (9, 9), (20, 3), (7, 7)])
    assert d == 0.0 and p == q == (5, 5)


def test_two_or_three_duplicate_points_in_a_base_case():
    assert closest_pair([(1, 1), (1, 1)]) == (0.0, ((1, 1), (1, 1)))
    assert closest_pair([(1, 1), (1, 1), (9, 9)])[0] == 0.0


def test_all_points_identical():
    assert closest_pair([(2, 2)] * 9)[0] == 0.0


def test_all_collinear_vertical_and_horizontal():
    assert closest_pair([(0, y * 3) for y in range(50)] + [(0, 61)])[0] == 1.0       # 60 and 61
    assert closest_pair([(x * 4, 7) for x in range(40)])[0] == 4.0


def test_closest_pair_straddling_the_dividing_line():
    # left half far apart, right half far apart, but one cross pair is the closest
    P = [(0, 0), (0, 100), (0, 200), (49, 50), (51, 50), (100, 0), (100, 100), (100, 200)]
    d, (p, q) = closest_pair(P)
    assert d == 2.0 and {p, q} == {(49, 50), (51, 50)}


def test_points_with_equal_x_straddling_the_midline():
    P = [(5, y) for y in (0, 10, 20, 30, 31, 50, 60, 70)]
    assert closest_pair(P)[0] == 1.0


def test_negative_and_float_coordinates():
    assert closest_pair([(-1.5, -1.5), (-1.5, -1.0), (3, 3), (10, -10)])[0] == pytest.approx(0.5)


def test_input_not_mutated_and_accepts_tuples_or_lists_of_tuples():
    P = [(3, 1), (1, 2), (2, 2), (9, 9)]; copy = list(P)
    closest_pair(P); assert P == copy
    closest_pair(tuple(P))


def test_returned_pair_realises_the_returned_distance():
    for seed in range(20):
        d, (p, q) = closest_pair(pts(seed, 60))
        assert math.dist(p, q) == pytest.approx(d)


@pytest.mark.parametrize("seed", range(60))
def test_matches_brute_force_on_random_inputs(seed):
    r = random.Random(seed)
    n = r.randint(2, 120)
    P = pts(seed, n, hi=r.choice([5, 30, 1000]), integer=r.random() < 0.5)       # small integer grids force ties + duplicates
    assert closest_pair(P)[0] == pytest.approx(closest_pair_brute(P)[0], abs=1e-12)


def test_clustered_and_adversarial_distributions():
    r = random.Random(3)
    clustered = [(r.gauss(0, 1), r.gauss(0, 1)) for _ in range(300)] + [(r.gauss(1e5, 1), r.gauss(1e5, 1)) for _ in range(300)]
    line_with_noise = [(i, r.uniform(0, 0.001)) for i in range(400)]
    for P in (clustered, line_with_noise):
        assert closest_pair(P)[0] == pytest.approx(closest_pair_brute(P)[0])


def test_strip_lookahead_is_a_small_constant_even_for_large_inputs():
    # the textbook bound is 7 following points; we stop earlier (y-gap break), so measured lookahead must be <= 7
    for seed, n in ((1, 2000), (2, 5000)):
        st = Stats(); closest_pair(pts(seed, n), st)
        assert 1 <= st.max_lookahead <= 7
        assert st.strip_checks < 8 * n * math.log2(n)                                # near-linear work in strips


def test_lookahead_bound_on_dense_integer_grid():
    P = [(x, y) for x in range(40) for y in range(40)]                              # many ties, closest pair distance 1
    st = Stats(); d, _ = closest_pair(P, st)
    assert d == 1.0 and st.max_lookahead <= 7


def test_base_case_threshold_used():
    st = Stats(); closest_pair(pts(1, 3), st); assert st.brute_calls == 1
    st = Stats(); closest_pair(pts(1, 100), st); assert st.brute_calls > 10


def test_large_input_runs_fast_enough():
    import time
    P = pts(5, 50_000, hi=10**6)
    t = time.perf_counter(); closest_pair(P); assert time.perf_counter() - t < 5
