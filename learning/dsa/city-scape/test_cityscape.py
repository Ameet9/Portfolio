import random

import pytest

from cityscape import brute_force, dp, main, render, two_pointers, water_levels

CLASSIC = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
ALL = (brute_force, dp, two_pointers)


@pytest.mark.parametrize("f", ALL)
def test_classic_examples(f):
    assert f(CLASSIC) == 6
    assert f([4, 2, 0, 3, 2, 5]) == 9
    assert f([3, 0, 3]) == 3


@pytest.mark.parametrize("f", ALL)
@pytest.mark.parametrize("h,expected", [([], 0), ([5], 0), ([1, 2], 0), ([2, 1], 0), ([0, 0, 0], 0), ([1, 2, 3, 4], 0), ([4, 3, 2, 1], 0),
                                       ([2, 2, 2], 0), ([5, 0, 5], 5), ([0, 5, 0], 0), ([5, 0, 0, 0, 5], 15)])
def test_edge_cases(f, h, expected):
    assert f(h) == expected


@pytest.mark.parametrize("seed", range(300))
def test_all_three_agree_on_random_skylines(seed):
    rng = random.Random(seed)
    h = [rng.randint(0, rng.choice([2, 5, 20])) for _ in range(rng.randint(0, 40))]
    assert brute_force(h) == dp(h) == two_pointers(h) == sum(water_levels(h))


def test_independent_row_by_row_simulation_agrees():
    """A fourth, structurally different method: fill each horizontal row between the outermost buildings of that height."""
    rng = random.Random(1)
    for _ in range(100):
        h = [rng.randint(0, 6) for _ in range(rng.randint(0, 25))]
        total = 0
        for level in range(1, (max(h) if h else 0) + 1):
            idx = [i for i, x in enumerate(h) if x >= level]
            if idx:
                total += (idx[-1] - idx[0] + 1) - len(idx)
        assert total == two_pointers(h)


def test_water_never_negative_and_never_above_the_lower_wall():
    rng = random.Random(2)
    for _ in range(200):
        h = [rng.randint(0, 9) for _ in range(30)]
        w = water_levels(h)
        assert all(x >= 0 for x in w)
        assert all(h[i] + w[i] <= min(max(h[: i + 1]), max(h[i:])) for i in range(len(h)))


def test_input_is_not_mutated():
    h = list(CLASSIC); two_pointers(h); dp(h); brute_force(h)
    assert h == CLASSIC


@pytest.mark.parametrize("bad", [[-1], [1.5], ["3"], [True]])
@pytest.mark.parametrize("f", ALL)
def test_validation(f, bad):
    with pytest.raises(ValueError):
        f(bad)


def test_large_input_is_linear_and_exact():
    n = 200_000
    h = [(i * 7919) % 1000 for i in range(n)]
    assert two_pointers(h) == dp(h)
    assert two_pointers([10] + [0] * (n - 2) + [10]) == 10 * (n - 2)


def test_ascii_visualiser_matches_the_known_picture():
    assert render(CLASSIC).splitlines() == [
        "       #    ",
        "   #~~~##~# ",
        " #~##~######",
        "------------",
    ]


def test_cli(capsys):
    assert main(["3,0,3"]) == 0
    out = capsys.readouterr().out
    assert "trapped water: 3" in out and "#~#" in out
    assert main(["1,x"]) == 2
    assert main([]) == 0 and "trapped water: 6" in capsys.readouterr().out
