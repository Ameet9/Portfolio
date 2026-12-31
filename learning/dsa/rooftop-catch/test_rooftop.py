import random

import pytest

from rooftop import brute_force, render, trap_rain_water, water_depths


def test_leetcode_example():
    assert trap_rain_water([[1, 4, 3, 1, 3, 2], [3, 2, 1, 3, 2, 4], [2, 3, 3, 2, 3, 1]]) == 4


def test_leetcode_example_2():
    g = [[3, 3, 3, 3, 3], [3, 2, 2, 2, 3], [3, 2, 1, 2, 3], [3, 2, 2, 2, 3], [3, 3, 3, 3, 3]]
    assert trap_rain_water(g) == 10


def test_hand_verified_4x4():
    g = [[5, 5, 5, 5], [5, 1, 2, 5], [5, 3, 1, 5], [5, 5, 5, 5]]
    assert trap_rain_water(g) == (4 + 3 + 2 + 4)  # every interior cell fills to 5


def test_leak_through_a_low_border_cell():
    g = [[5, 5, 5, 5], [5, 1, 1, 5], [5, 1, 1, 0], [5, 5, 5, 5]]  # the 0 on the border lets everything drain
    assert trap_rain_water(g) == 0


def test_leak_path_lowers_only_part_of_the_basin():
    g = [[9, 9, 9, 9, 9], [9, 1, 1, 1, 9], [9, 1, 1, 1, 3], [9, 9, 9, 9, 9]]  # exit at height 3
    assert trap_rain_water(g) == 6 * 2


def test_flat_and_slope_trap_nothing():
    assert trap_rain_water([[2] * 5 for _ in range(5)]) == 0
    assert trap_rain_water([[r + c for c in range(5)] for r in range(5)]) == 0


def test_single_deep_pit():
    g = [[4, 4, 4], [4, 0, 4], [4, 4, 4]]
    assert trap_rain_water(g) == 4


def test_too_small_to_hold_water():
    assert trap_rain_water([]) == 0
    assert trap_rain_water([[1, 2, 3]]) == 0
    assert trap_rain_water([[5, 5], [5, 5]]) == 0
    assert trap_rain_water([[1], [1], [1]]) == 0


def test_ragged_grid_rejected():
    with pytest.raises(ValueError):
        trap_rain_water([[1, 2, 3], [1, 2], [1, 2, 3]])


def test_input_not_mutated():
    g = [[3, 3, 3], [3, 0, 3], [3, 3, 3]]
    trap_rain_water(g)
    assert g == [[3, 3, 3], [3, 0, 3], [3, 3, 3]]


def test_water_depths_and_render():
    g = [[3, 3, 3], [3, 1, 3], [3, 3, 3]]
    assert water_depths(g)[1][1] == 2
    assert render(g) == "...\n.2.\n..."
    assert render([[1, 1]]) == ".."


def test_water_depth_sum_equals_total():
    rng = random.Random(4)
    g = [[rng.randint(0, 9) for _ in range(7)] for _ in range(6)]
    assert sum(map(sum, water_depths(g))) == trap_rain_water(g)


def test_render_caps_depth_digit_at_9():
    g = [[20, 20, 20], [20, 0, 20], [20, 20, 20]]
    assert render(g) == "...\n.9.\n..."


@pytest.mark.parametrize("seed", range(150))
def test_matches_fixpoint_oracle_on_random_grids(seed):
    rng = random.Random(seed)
    R, C = rng.randint(3, 7), rng.randint(3, 7)
    g = [[rng.randint(0, rng.choice([2, 5, 12])) for _ in range(C)] for _ in range(R)]
    assert trap_rain_water(g) == brute_force(g)


def test_large_grid_performance_and_nonnegative():
    rng = random.Random(1)
    g = [[rng.randint(0, 100) for _ in range(300)] for _ in range(300)]
    assert trap_rain_water(g) >= 0
