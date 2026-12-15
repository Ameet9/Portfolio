import random

import pytest

from rain import brute, mono_stack, prefix_suffix, render, two_pointer

ALL = [brute, prefix_suffix, two_pointer, mono_stack]


@pytest.mark.parametrize("f", ALL)
@pytest.mark.parametrize("h,want", [
    ([], 0), ([5], 0), ([3, 3], 0),
    ([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1], 6),      # LeetCode 42
    ([4, 2, 0, 3, 2, 5], 9),
    ([1, 2, 3, 4], 0), ([4, 3, 2, 1], 0),           # monotonic: nothing trapped
    ([3, 0, 3], 3), ([5, 0, 0, 0, 5], 15),
    ([0, 0, 0], 0),
])
def test_known_cases(f, h, want):
    assert f(h) == want


def test_all_agree_on_random_inputs():
    rng = random.Random(5)
    for _ in range(2000):
        h = [rng.randint(0, 8) for _ in range(rng.randint(0, 30))]
        assert len({f(h) for f in ALL}) == 1, h


@pytest.mark.parametrize("f", ALL)
@pytest.mark.parametrize("bad", [[1, -1], [1.5], ["a"], [True]])
def test_rejects_invalid_heights(f, bad):
    with pytest.raises(ValueError):
        f(bad)


def test_does_not_mutate_input():
    h = [3, 0, 2, 0, 4]
    for f in ALL:
        f(h)
    assert h == [3, 0, 2, 0, 4]


def test_large_input_stays_linear_for_fast_versions():
    h = [i % 100 for i in range(200_000)]
    assert two_pointer(h) == prefix_suffix(h) == mono_stack(h)


def test_render_matches_total_water():
    h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
    art = render(h)
    assert art.count("~") == two_pointer(h) == 6
    assert art.splitlines()[0].count("#") == 1                      # only the 3 reaches the top row
    assert render([]) == ""
