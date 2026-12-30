import itertools
import random

import pytest

from inversioncount import (brute_force, count_inversions, fenwick_count, kendall_tau_correlation, kendall_tau_distance,
                            merge_count, min_adjacent_swaps)


def test_tiny_known_cases():
    assert count_inversions([]) == 0
    assert count_inversions([5]) == 0
    assert count_inversions([1, 2]) == 0
    assert count_inversions([2, 1]) == 1
    assert count_inversions([2, 4, 1, 3, 5]) == 3          # (2,1) (4,1) (4,3)
    assert count_inversions([1, 20, 6, 4, 5]) == 5


@pytest.mark.parametrize("n", [0, 1, 2, 3, 10, 100, 1000])
def test_sorted_has_zero_and_reversed_has_the_maximum(n):
    assert count_inversions(list(range(n))) == 0
    assert count_inversions(list(range(n, 0, -1))) == n * (n - 1) // 2


def test_all_equal_has_zero_inversions():
    assert count_inversions([7] * 50) == 0


def test_duplicates_strict_greater_only():
    assert count_inversions([2, 2, 1]) == 2                # (2,1) twice, (2,2) is NOT an inversion
    assert count_inversions([1, 1, 2, 2]) == 0
    assert count_inversions([2, 1, 2, 1]) == 3
    assert count_inversions([3, 3, 3, 1, 1]) == 6


def test_merge_count_returns_the_sorted_array_and_does_not_mutate_input():
    a = [5, 2, 9, 1, 5, 6, 0]
    before = list(a)
    s, inv = merge_count(a)
    assert s == sorted(a) and a == before and inv == brute_force(a)


def test_stability_of_the_merge_sort():
    items = [(2, "a"), (1, "b"), (2, "c"), (1, "d")]

    class K:                                               # compare by first element only
        def __init__(self, t): self.t = t
        def __lt__(self, o): return self.t[0] < o.t[0]
        def __gt__(self, o): return self.t[0] > o.t[0]
    s, _ = merge_count([K(t) for t in items])
    assert [k.t for k in s] == [(1, "b"), (1, "d"), (2, "a"), (2, "c")]


def test_works_on_strings_floats_and_negatives():
    assert count_inversions(["b", "a", "c"]) == 1
    assert count_inversions([0.5, -1.5, 0.25]) == 2
    assert count_inversions([-1, -2, -3]) == 3


def test_every_permutation_of_five_against_brute_force():
    for p in itertools.permutations(range(5)):
        assert count_inversions(p) == brute_force(p) == fenwick_count(p)


@pytest.mark.parametrize("seed", range(40))
def test_random_small_arrays_vs_oracle_with_many_duplicates(seed):
    rng = random.Random(seed)
    for _ in range(25):
        a = [rng.randint(-5, 5) for _ in range(rng.randint(0, 12))]
        want = brute_force(a)
        assert count_inversions(a) == want
        assert fenwick_count(a) == want


def test_non_power_of_two_sizes():
    rng = random.Random(1)
    for n in (3, 5, 6, 7, 9, 15, 17, 31, 33, 100, 129):
        a = [rng.randint(0, 40) for _ in range(n)]
        assert count_inversions(a) == brute_force(a)


def test_large_input_no_recursion_error_and_known_answer():
    n = 300_000
    a = list(range(n, 0, -1))
    assert count_inversions(a) == n * (n - 1) // 2          # exact, and well past Python's recursion limit
    rng = random.Random(0)
    b = [rng.random() for _ in range(200_000)]
    assert count_inversions(b) == fenwick_count(b)


def test_min_adjacent_swaps_equals_bubble_sort_swaps():
    rng = random.Random(4)
    for _ in range(50):
        a = [rng.randint(0, 9) for _ in range(rng.randint(0, 10))]
        b, swaps = list(a), 0
        for i in range(len(b)):
            for j in range(len(b) - 1 - i):
                if b[j] > b[j + 1]:
                    b[j], b[j + 1] = b[j + 1], b[j]
                    swaps += 1
        assert min_adjacent_swaps(a) == swaps


# ---------------------------------------------------------------- Kendall tau
def test_kendall_identical_reversed_and_one_swap():
    r = list("abcde")
    assert kendall_tau_distance(r, r) == 0 and kendall_tau_correlation(r, r) == 1.0
    assert kendall_tau_distance(r, r[::-1]) == 10 and kendall_tau_correlation(r, r[::-1]) == -1.0
    swapped = list("abdce")
    assert kendall_tau_distance(r, swapped) == 1
    assert kendall_tau_correlation(r, swapped) == pytest.approx(1 - 2 / 10)


def test_kendall_is_symmetric_and_matches_pairwise_definition():
    rng = random.Random(3)
    for _ in range(40):
        items = list(range(rng.randint(0, 9)))
        a, b = items[:], items[:]
        rng.shuffle(a); rng.shuffle(b)
        pa, pb = {x: i for i, x in enumerate(a)}, {x: i for i, x in enumerate(b)}
        want = sum(1 for x, y in itertools.combinations(items, 2) if (pa[x] < pa[y]) != (pb[x] < pb[y]))
        assert kendall_tau_distance(a, b) == want == kendall_tau_distance(b, a)


def test_kendall_search_ranking_example():
    ideal = ["doc1", "doc2", "doc3", "doc4"]
    engine = ["doc2", "doc1", "doc3", "doc4"]
    assert kendall_tau_distance(ideal, engine) == 1


def test_kendall_rejects_mismatched_or_duplicate_rankings():
    with pytest.raises(ValueError):
        kendall_tau_distance(["a", "b"], ["a", "c"])
    with pytest.raises(ValueError):
        kendall_tau_distance(["a", "a"], ["a", "a"])
    with pytest.raises(ValueError):
        kendall_tau_distance(["a", "b", "c"], ["a", "b"])
    assert kendall_tau_correlation([], []) == 1.0 and kendall_tau_correlation(["x"], ["x"]) == 1.0
