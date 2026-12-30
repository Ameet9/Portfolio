import random

import pytest

from discountzone import DiscountZone, Naive


def test_build_and_point_reads():
    z = DiscountZone([5, 1, 4, 2, 3])
    assert len(z) == 5
    assert z.to_list() == [5, 1, 4, 2, 3]
    assert z.range_sum(0, 4) == 15
    assert z.range_sum(1, 3) == 7


def test_range_add_then_sum_inside_outside_and_straddling():
    z = DiscountZone([10] * 10)
    z.range_add(3, 6, -4)
    assert z.range_sum(0, 9) == 100 - 16
    assert z.range_sum(3, 6) == 24
    assert z.range_sum(0, 2) == 30
    assert z.range_sum(5, 9) == 2 * 6 + 3 * 10
    assert z.to_list() == [10, 10, 10, 6, 6, 6, 6, 10, 10, 10]


def test_overlapping_updates_accumulate():
    z = DiscountZone([0] * 8)
    z.range_add(0, 5, 2)
    z.range_add(3, 7, 3)
    assert z.to_list() == [2, 2, 2, 5, 5, 5, 3, 3]


def test_update_after_query_still_correct_lazy_pushed_down():
    z = DiscountZone([1] * 16)
    z.range_add(0, 15, 1)         # lazy sits at the root
    assert z.range_sum(5, 5) == 2  # query forces a push-down
    z.range_add(5, 5, 10)
    assert z.range_sum(4, 6) == 2 + 12 + 2
    assert z.range_sum(0, 15) == 32 + 10


def test_negative_values_and_zero_delta():
    z = DiscountZone([-3, 4, -5])
    z.range_add(0, 2, 0)
    assert z.range_sum(0, 2) == -4
    z.range_add(0, 1, -10)
    assert z.to_list() == [-13, -6, -5]


def test_single_element():
    z = DiscountZone([7])
    z.range_add(0, 0, 3)
    assert z.range_sum(0, 0) == 10


def test_empty_structure():
    z = DiscountZone([])
    assert len(z) == 0 and z.to_list() == []
    with pytest.raises(IndexError):
        z.range_sum(0, 0)
    with pytest.raises(IndexError):
        z.range_add(0, 0, 1)


@pytest.mark.parametrize("l,r", [(-1, 2), (0, 5), (3, 2), (5, 6)])
def test_bad_ranges_rejected_and_state_untouched(l, r):
    z = DiscountZone([1, 2, 3, 4, 5])
    with pytest.raises(IndexError):
        z.range_add(l, r, 100)
    with pytest.raises(IndexError):
        z.range_sum(l, r)
    assert z.to_list() == [1, 2, 3, 4, 5]


def test_big_numbers_are_exact_python_ints():
    z = DiscountZone([10 ** 18] * 4)
    z.range_add(0, 3, 10 ** 18)
    assert z.range_sum(0, 3) == 8 * 10 ** 18


@pytest.mark.parametrize("seed", range(60))
def test_random_against_naive_oracle(seed):
    rng = random.Random(seed)
    n = rng.choice([1, 2, 3, 7, 8, 9, 31, 64, 100])
    base = [rng.randint(-50, 50) for _ in range(n)]
    z, o = DiscountZone(base), Naive(base)
    for _ in range(400):
        l = rng.randrange(n)
        r = rng.randrange(l, n)
        if rng.random() < 0.5:
            d = rng.randint(-20, 20)
            z.range_add(l, r, d)
            o.range_add(l, r, d)
        else:
            assert z.range_sum(l, r) == o.range_sum(l, r), (seed, l, r)
    assert z.to_list() == o.a


def test_lazy_tags_do_not_leak_between_siblings():
    # adjust only the left half repeatedly; the right half must never change
    z = DiscountZone(list(range(32)))
    for _ in range(50):
        z.range_add(0, 15, 1)
        z.range_add(0, 7, -1)
    assert z.range_sum(16, 31) == sum(range(16, 32))
    assert z.range_sum(0, 7) == sum(range(8))
    assert z.range_sum(8, 15) == sum(range(8, 16)) + 8 * 50
