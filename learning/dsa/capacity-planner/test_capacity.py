import random

import pytest

from capacity import can_ship, days_needed, min_capacity, min_capacity_brute


def test_classic_examples():
    assert min_capacity([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5) == 15
    assert min_capacity([3, 2, 2, 4, 1, 4], 3) == 6
    assert min_capacity([1, 2, 3, 1, 1], 4) == 3


def test_one_day_is_total_and_n_days_is_max():
    w = [4, 8, 2]
    assert min_capacity(w, 1) == sum(w)
    assert min_capacity(w, len(w)) == max(w)


def test_single_package():
    assert min_capacity([7], 1) == 7


def test_predicate_is_monotonic():
    w = [5, 1, 9, 3, 7, 2]
    flags = [can_ship(w, 3, c) for c in range(1, sum(w) + 1)]
    first_true = flags.index(True)
    assert not any(flags[:first_true]) and all(flags[first_true:])


def test_matches_brute_force_on_random_inputs():
    rng = random.Random(3)
    for _ in range(300):
        w = [rng.randint(1, 30) for _ in range(rng.randint(1, 12))]
        d = rng.randint(1, len(w))
        assert min_capacity(w, d) == min_capacity_brute(w, d)


def test_answer_is_tight():
    w, d = [3, 2, 2, 4, 1, 4], 3
    ans = min_capacity(w, d)
    assert days_needed(w, ans) <= d
    assert days_needed(w, ans - 1) > d


@pytest.mark.parametrize("w,d", [([], 1), ([1, 2], 0), ([1, 2], 3), ([0, 1], 1), ([-1, 2], 1)])
def test_invalid_input_rejected(w, d):
    with pytest.raises(ValueError):
        min_capacity(w, d)


def test_trace_records_shrinking_range():
    trace = []
    min_capacity([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5, trace)
    widths = [hi - lo for lo, hi, *_ in trace]
    assert widths == sorted(widths, reverse=True) and len(trace) >= 3
