import random

import pytest

from hull import brute_force_hull, convex_hull, cross, hull_area


def test_cross_sign():
    assert cross((0, 0), (1, 0), (1, 1)) > 0   # left turn
    assert cross((0, 0), (1, 0), (1, -1)) < 0  # right turn
    assert cross((0, 0), (1, 1), (2, 2)) == 0


def test_square_with_interior_points():
    pts = [(0, 0), (4, 0), (4, 4), (0, 4), (2, 2), (1, 1), (3, 1)]
    assert convex_hull(pts) == [(0, 0), (4, 0), (4, 4), (0, 4)]


def test_counter_clockwise_from_lowest_leftmost():
    h = convex_hull([(5, 5), (0, 0), (5, 0), (0, 5), (2, 9)])
    assert h[0] == (0, 0)
    assert all(cross(h[i], h[(i + 1) % len(h)], h[(i + 2) % len(h)]) > 0 for i in range(len(h)))


def test_collinear_points_on_edges_excluded():
    assert convex_hull([(0, 0), (2, 0), (4, 0), (4, 4), (0, 4), (0, 2)]) == [(0, 0), (4, 0), (4, 4), (0, 4)]


def test_all_collinear_returns_endpoints():
    assert convex_hull([(0, 0), (1, 1), (2, 2), (3, 3)]) == [(0, 0), (3, 3)]
    assert convex_hull([(2, 0), (2, 5), (2, 3)]) == [(2, 0), (2, 5)]


@pytest.mark.parametrize("pts,exp", [([], []), ([(1, 1)], [(1, 1)]), ([(1, 1), (1, 1)], [(1, 1)]), ([(3, 3), (1, 1)], [(1, 1), (3, 3)])])
def test_tiny_inputs(pts, exp):
    assert convex_hull(pts) == exp


def test_duplicates_ignored():
    assert convex_hull([(0, 0), (0, 0), (1, 0), (1, 0), (0, 1)]) == [(0, 0), (1, 0), (0, 1)]


def test_input_not_mutated():
    pts = [(3, 1), (0, 0), (1, 5)]
    copy = list(pts)
    convex_hull(pts)
    assert pts == copy


def test_area():
    assert hull_area(convex_hull([(0, 0), (4, 0), (4, 3), (0, 3), (1, 1)])) == 12
    assert hull_area([(0, 0), (1, 1)]) == 0


@pytest.mark.parametrize("seed", range(80))
def test_matches_brute_force_and_is_convex_and_contains_all(seed):
    rng = random.Random(seed)
    n = rng.randint(1, 25)
    pts = [(rng.randint(0, 8), rng.randint(0, 8)) for _ in range(n)]  # small grid: lots of collinear/duplicate cases
    h = convex_hull(pts)
    assert set(h) == brute_force_hull(pts)
    if len(h) >= 3:
        k = len(h)
        assert all(cross(h[i], h[(i + 1) % k], h[(i + 2) % k]) > 0 for i in range(k))   # strictly convex
        assert all(cross(h[i], h[(i + 1) % k], p) >= 0 for i in range(k) for p in pts)  # every point inside or on


def test_float_points():
    h = convex_hull([(0.0, 0.0), (1.5, 0.0), (1.5, 2.5), (0.0, 2.5), (0.7, 1.1)])
    assert hull_area(h) == pytest.approx(3.75)


def test_large_input_is_fast_and_correct_size():
    rng = random.Random(0)
    import math
    circle = [(math.cos(t) * 1000, math.sin(t) * 1000) for t in (i * 2 * math.pi / 2000 for i in range(2000))]
    inner = [(rng.uniform(-500, 500), rng.uniform(-500, 500)) for _ in range(50_000)]
    assert len(convex_hull(circle + inner)) == 2000


def test_area_is_orientation_independent():
    ccw = [(0, 0), (4, 0), (4, 3), (0, 3)]
    assert hull_area(ccw) == hull_area(ccw[::-1]) == 12
