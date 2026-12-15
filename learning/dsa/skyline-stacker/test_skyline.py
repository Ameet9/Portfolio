import random

import pytest

from skyline import stack_fast, stack_quadratic

IMPLS = [stack_quadratic, stack_fast]


def valid(chain, boxes):
    it = iter(boxes)
    in_order = all(any(b == c for b in it) for c in chain)  # subsequence check
    return in_order and all(a[0] > b[0] for a, b in zip(chain, chain[1:]))


@pytest.mark.parametrize("f", IMPLS)
def test_empty_and_single(f):
    assert f([]) == []
    assert f([(5, 1)]) == [(5, 1)]


@pytest.mark.parametrize("f", IMPLS)
def test_classic(f):
    boxes = [(10, 1), (9, 1), (2, 1), (5, 1), (3, 1), (7, 1), (101, 1), (18, 1)]
    assert len(f(boxes)) == 4  # 10,9,5,3 or 10,9,7,... any longest
    assert valid(f(boxes), boxes)


@pytest.mark.parametrize("f", IMPLS)
def test_ties_are_not_stackable(f):
    boxes = [(5, 1), (5, 2), (5, 3)]
    assert len(f(boxes)) == 1


@pytest.mark.parametrize("f", IMPLS)
def test_already_sorted_and_reverse(f):
    asc = [(i, 0) for i in range(1, 8)]
    desc = asc[::-1]
    assert len(f(asc)) == 1
    assert f(desc) == desc


@pytest.mark.parametrize("f", IMPLS)
def test_returns_actual_boxes_with_heights(f):
    boxes = [(9, 11), (4, 22), (6, 33), (3, 44)]
    chain = f(boxes)
    assert chain == [(9, 11), (6, 33), (3, 44)] or len(chain) == 3
    assert valid(chain, boxes)


def test_fast_matches_quadratic_on_random_inputs():
    rng = random.Random(0)
    for _ in range(500):
        n = rng.randint(0, 40)
        boxes = [(rng.randint(1, 15), rng.randint(1, 9)) for _ in range(n)]  # many ties
        a, b = stack_quadratic(boxes), stack_fast(boxes)
        assert len(a) == len(b)
        assert valid(a, boxes) and valid(b, boxes)


def test_fast_handles_large_input():
    boxes = [(10_000 - i, 1) for i in range(100_000 // 10)]
    assert len(stack_fast(boxes)) == len(boxes)
