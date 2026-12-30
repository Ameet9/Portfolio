import math
import random

import pytest

from routemax import (MAX_N, brute_force, euclidean_matrix, held_karp, nearest_neighbour, tour_cost)


def rand_matrix(n, rng, asym=False):
    m = [[0 if i == j else rng.randint(1, 50) for j in range(n)] for i in range(n)]
    if not asym:
        for i in range(n):
            for j in range(i):
                m[i][j] = m[j][i]
    return m


def test_square_has_the_perimeter_as_its_optimal_tour():
    pts = [(0, 0), (0, 1), (1, 1), (1, 0)]
    cost, order = held_karp(euclidean_matrix(pts))
    assert cost == pytest.approx(4.0) and order[0] == order[-1] == 0 and sorted(order[:-1]) == [0, 1, 2, 3]


def test_crossing_order_is_not_chosen():
    pts = [(0, 0), (1, 1), (1, 0), (0, 1)]            # given in a 'crossed' order
    cost, _ = held_karp(euclidean_matrix(pts))
    assert cost == pytest.approx(4.0)


def test_one_two_and_three_cities():
    assert held_karp([[0]]) == (0.0, [0, 0])
    assert held_karp([[0]], round_trip=False) == (0.0, [0])
    assert held_karp([[0, 5], [7, 0]]) == (12, [0, 1, 0])
    assert held_karp([[0, 5], [7, 0]], round_trip=False) == (5, [0, 1])
    cost, order = held_karp([[0, 1, 4], [1, 0, 2], [4, 2, 0]])
    assert cost == 7 and order[0] == order[-1]


@pytest.mark.parametrize("seed", range(60))
def test_matches_brute_force_symmetric_and_asymmetric(seed):
    rng = random.Random(seed)
    n = rng.randint(2, 8)
    d = rand_matrix(n, rng, asym=seed % 2 == 0)
    start = rng.randrange(n)
    rt = seed % 3 != 0
    c1, o1 = held_karp(d, start, rt)
    c2, _ = brute_force(d, start, rt)
    assert c1 == c2
    assert tour_cost(d, o1) == c1                                  # the returned path really costs that
    assert o1[0] == start and (o1[-1] == start if rt else len(set(o1)) == n)
    assert sorted(o1[:-1] if rt else o1) == list(range(n))         # every city exactly once


def test_unreachable_cities_give_infinity():
    inf = math.inf
    d = [[0, 1, inf], [1, 0, inf], [inf, inf, 0]]
    cost, order = held_karp(d)
    assert cost == inf and order == []


def test_one_way_edges_are_respected():
    inf = math.inf
    d = [[0, 1, inf], [inf, 0, 1], [1, inf, 0]]                    # only 0->1->2->0 exists
    cost, order = held_karp(d)
    assert cost == 3 and order == [0, 1, 2, 0]
    assert held_karp(d, start=1)[1] == [1, 2, 0, 1]


def test_zero_distance_ties_and_float_weights():
    d = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
    assert held_karp(d)[0] == 0
    d = [[0, .1, .2], [.1, 0, .3], [.2, .3, 0]]
    assert held_karp(d)[0] == pytest.approx(.6)


def test_nearest_neighbour_is_never_better_and_sometimes_worse():
    worse = 0
    for seed in range(40):
        rng = random.Random(seed)
        pts = [(rng.random(), rng.random()) for _ in range(9)]
        d = euclidean_matrix(pts)
        opt, _ = held_karp(d)
        nn, _ = nearest_neighbour(d)
        assert nn >= opt - 1e-9
        worse += nn > opt + 1e-9
    assert worse > 0


@pytest.mark.parametrize("bad", [[], [[0, 1]], [[0, -1], [1, 0]], [[0, float("nan")], [1, 0]]])
def test_input_validation(bad):
    with pytest.raises(ValueError):
        held_karp(bad)


def test_start_and_size_limits():
    with pytest.raises(ValueError):
        held_karp([[0, 1], [1, 0]], start=2)
    with pytest.raises(ValueError):
        held_karp([[0] * (MAX_N + 1) for _ in range(MAX_N + 1)])
