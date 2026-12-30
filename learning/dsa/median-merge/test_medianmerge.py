import math
import random
import statistics

import pytest

from medianmerge import kth_smallest, median_bruteforce, median_sorted_arrays


def test_known_cases_odd_even_and_leetcode_examples():
    assert median_sorted_arrays([1, 3], [2]) == 2.0
    assert median_sorted_arrays([1, 2], [3, 4]) == 2.5
    assert median_sorted_arrays([0, 0], [0, 0]) == 0.0
    assert median_sorted_arrays([2], []) == 2.0
    assert median_sorted_arrays([], [2, 3]) == 2.5
    assert median_sorted_arrays([1], [1]) == 1.0


def test_either_array_empty_or_tiny_against_huge():
    big = list(range(1000))
    assert median_sorted_arrays([], big) == statistics.median(big)
    assert median_sorted_arrays(big, []) == statistics.median(big)
    assert median_sorted_arrays([-5], big) == statistics.median([-5] + big)
    assert median_sorted_arrays(big, [10_000]) == statistics.median(big + [10_000])


def test_arrays_that_do_not_overlap_in_either_order():
    a, b = [1, 2, 3], [10, 20, 30, 40]
    assert median_sorted_arrays(a, b) == 10 == median_sorted_arrays(b, a)
    assert median_sorted_arrays([10, 20], [1, 2, 3, 4, 5]) == statistics.median([1, 2, 3, 4, 5, 10, 20])


def test_argument_order_never_matters():
    rnd = random.Random(8)
    for _ in range(200):
        a = sorted(rnd.randint(0, 20) for _ in range(rnd.randint(0, 9)))
        b = sorted(rnd.randint(0, 20) for _ in range(rnd.randint(0, 9)))
        if a or b:
            assert median_sorted_arrays(a, b) == median_sorted_arrays(b, a)


def test_matches_brute_force_on_thousands_of_random_pairs():
    rnd = random.Random(1)
    for _ in range(5000):
        m, n = rnd.randint(0, 12), rnd.randint(0, 12)
        if m + n == 0:
            continue
        spread = rnd.choice([3, 50, 10**6])                           # lots of duplicates / few duplicates
        a = sorted(rnd.randint(-spread, spread) for _ in range(m))
        b = sorted(rnd.randint(-spread, spread) for _ in range(n))
        assert median_sorted_arrays(a, b) == median_bruteforce(a, b) == statistics.median(a + b), (a, b)


def test_floats_and_infinities_of_real_data():
    a, b = [0.1, 0.25, 0.9], [0.2, 0.3]
    assert median_sorted_arrays(a, b) == statistics.median(a + b)
    assert median_sorted_arrays([1.5, math.inf], [2.5]) == 2.5


def test_kth_smallest_matches_sorted_for_every_k():
    rnd = random.Random(5)
    for _ in range(300):
        a = sorted(rnd.randint(0, 30) for _ in range(rnd.randint(0, 10)))
        b = sorted(rnd.randint(0, 30) for _ in range(rnd.randint(0, 10)))
        both = sorted(a + b)
        for k in range(1, len(both) + 1):
            assert kth_smallest(a, b, k) == both[k - 1], (a, b, k)
    with pytest.raises(ValueError):
        kth_smallest([1], [2], 3)
    with pytest.raises(ValueError):
        kth_smallest([1], [2], 0)


def test_median_is_just_the_kth_with_k_in_the_middle():
    a, b = [1, 4, 9, 12], [2, 3, 20]
    n = len(a) + len(b)
    assert kth_smallest(a, b, (n + 1) // 2) == median_sorted_arrays(a, b) == 4


class Counting(list):
    reads = 0
    def __getitem__(self, i):
        Counting.reads += 1
        return super().__getitem__(i)


def test_reads_grow_logarithmically_not_linearly():
    def reads_for(size):
        Counting.reads = 0
        a = Counting(range(0, 2 * size, 2)); b = Counting(range(1, 2 * size, 2))
        median_sorted_arrays(a, b, validate=False)
        return Counting.reads
    small, big = reads_for(1_000), reads_for(1_000_000)
    assert small < 80 and big < 120                                    # about 4 reads per halving of 10^6 = 20 steps
    assert big < small * 3                                             # 1000x the data, under 3x the reads


def test_input_validation():
    for a, b in (([3, 1], [2]), ([1], [5, 2]), ([float("nan")], [1]), (["1"], [2]), ([True], [2]), ([], [])):
        with pytest.raises(ValueError):
            median_sorted_arrays(a, b)                                 # type: ignore[arg-type]
    with pytest.raises(ValueError):
        median_bruteforce([], [])


def test_default_validation_costs_a_full_scan_which_is_why_it_can_be_turned_off():
    Counting.reads = 0
    a = Counting(range(0, 2000, 2)); b = Counting(range(1, 2000, 2))
    median_sorted_arrays(a, b)
    assert Counting.reads >= 1000 + 1000                                  # every element was read by the check
