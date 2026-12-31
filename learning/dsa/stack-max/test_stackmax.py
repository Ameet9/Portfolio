import itertools
import random
import sys

import pytest

from stackmax import brute_force, memoized, rod_cutting, solve, tabulated, zero_one

CLASSIC = [(1, 1), (3, 4), (4, 5), (5, 7)]


def test_known_answer():
    assert tabulated(CLASSIC, 8) == 11  # 5+3 -> 7+4


def test_unbounded_allows_reuse_but_zero_one_does_not():
    assert tabulated([(2, 3)], 10) == 15
    assert zero_one([(2, 3)], 10) == 3


def test_loop_direction_matters():
    items = [(3, 5), (2, 2)]
    assert tabulated(items, 9) == 15  # three of the first
    assert zero_one(items, 9) == 7    # one of each


def test_money_can_go_unspent():
    assert tabulated([(5, 10)], 4) == 0
    assert tabulated([(5, 10)], 9) == 10


def test_budget_zero_and_no_items():
    assert tabulated([(1, 5)], 0) == 0
    assert tabulated([], 10) == 0


def test_zero_capacity_items_are_never_chosen():
    assert solve([(1, 0), (2, 3)], 6) == (9, [0, 3])


@pytest.mark.parametrize("args", [([(0, 5)], 5), ([(-1, 5)], 5), ([(1, -5)], 5), ([(1, 1)], -1)])
def test_validation(args):
    for fn in (brute_force, memoized, tabulated, zero_one):
        with pytest.raises(ValueError):
            fn(*args)


def test_reconstruction_is_consistent():
    best, counts = solve(CLASSIC, 23)
    assert sum(c * it[0] for c, it in zip(counts, CLASSIC)) <= 23
    assert sum(c * it[1] for c, it in zip(counts, CLASSIC)) == best


def test_reconstruction_with_unspent_budget():
    assert solve([(4, 9)], 11) == (18, [2])


@pytest.mark.parametrize("seed", range(80))
def test_all_implementations_agree(seed):
    rng = random.Random(seed)
    items = [(rng.randint(1, 9), rng.randint(0, 20)) for _ in range(rng.randint(1, 4))]
    budget = rng.randint(0, 14)
    expected = brute_force(items, budget)
    assert memoized(items, budget) == tabulated(items, budget) == expected
    best, counts = solve(items, budget)
    assert best == expected
    assert sum(c * i[1] for c, i in zip(counts, items)) == best
    assert sum(c * i[0] for c, i in zip(counts, items)) <= budget


@pytest.mark.parametrize("seed", range(40))
def test_zero_one_matches_exhaustive_subset_search(seed):
    rng = random.Random(seed)
    items = [(rng.randint(1, 8), rng.randint(0, 15)) for _ in range(rng.randint(1, 7))]
    budget = rng.randint(0, 18)
    best = max(sum(i[1] for i in sub) for r in range(len(items) + 1)
               for sub in itertools.combinations(items, r) if sum(i[0] for i in sub) <= budget)
    assert zero_one(items, budget) == best


def test_rod_cutting_classic():
    assert rod_cutting([1, 5, 8, 9, 10, 17, 17, 20], 8) == 22
    assert rod_cutting([3, 5, 8, 9, 10, 17, 17, 20], 8) == 24


def test_memoized_survives_deep_budget_without_touching_recursion_limit():
    before = sys.getrecursionlimit()
    assert memoized([(1, 1)], 20_000) == 20_000
    assert sys.getrecursionlimit() == before


def test_tabulated_handles_a_budget_brute_force_never_could():
    assert tabulated([(3, 4), (5, 7), (7, 10)], 100_000) > 0


def test_negative_capacity_rejected_even_by_one():
    with pytest.raises(ValueError):
        tabulated([(1, -1)], 5)
