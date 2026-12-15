import os
import random
import tempfile

import pytest

from brightest import Region, brightest_region_of_grid, centre, draw_region, find_brightest
from kadane import (brute_force_1d, brute_force_2d, kadane, max_product_subarray, max_submatrix, rect_sum)

R = random.Random(2026)


# ---------- 1D ----------
@pytest.mark.parametrize("nums,expected", [
    ([-2, 1, -3, 4, -1, 2, 1, -5, 4], (6, 3, 6)),
    ([5], (5, 0, 0)),
    ([-5], (-5, 0, 0)),
    ([-3, -1, -2], (-1, 1, 1)),                 # all negative: least-negative single element
    ([1, 2, 3], (6, 0, 2)),
    ([0, 0, 0], (0, 0, 0)),
    ([0, 5], (5, 1, 1)),                        # zero prefix not included: shortest region on ties
])
def test_kadane_known_cases(nums, expected):
    assert kadane(nums) == expected


def test_kadane_empty_raises():
    with pytest.raises(ValueError):
        kadane([])


def test_kadane_matches_brute_force_and_bounds_are_honest():
    for _ in range(2000):
        nums = [R.randint(-10, 10) for _ in range(R.randint(1, 14))]
        s, i, j = kadane(nums)
        assert s == brute_force_1d(nums)
        assert 0 <= i <= j < len(nums) and sum(nums[i:j + 1]) == s     # returned slice really has that sum


def test_kadane_large_input_is_linear_and_exact():
    nums = [1] * 500_000 + [-1_000_000] + [2] * 10
    assert kadane(nums) == (500_000, 0, 499_999)


# ---------- 2D ----------
def test_submatrix_known():
    m = [[1, 2, -1, -4, -20],
         [-8, -3, 4, 2, 1],
         [3, 8, 10, 1, 3],
         [-4, -1, 1, 7, -6]]
    s, top, left, bottom, right = max_submatrix(m)
    assert (s, top, left, bottom, right) == (29, 1, 1, 3, 3)
    assert rect_sum(m, top, left, bottom, right) == 29


@pytest.mark.parametrize("shape", [(1, 1), (1, 9), (9, 1), (5, 5), (3, 8), (8, 3), (6, 12), (12, 6)])
def test_submatrix_matches_brute_force_all_shapes(shape):
    for _ in range(150):
        m = [[R.randint(-9, 9) for _ in range(shape[1])] for _ in range(shape[0])]
        s, t, l, b, r = max_submatrix(m)
        assert s == brute_force_2d(m)
        assert 0 <= t <= b < shape[0] and 0 <= l <= r < shape[1]
        assert rect_sum(m, t, l, b, r) == s                           # boundaries describe the reported sum


def test_submatrix_all_negative_and_edge_cases():
    m = [[-5, -2], [-7, -9]]
    assert max_submatrix(m)[0] == -2
    assert max_submatrix([[3]]) == (3, 0, 0, 0, 0)
    with pytest.raises(ValueError):
        max_submatrix([])
    with pytest.raises(ValueError):
        max_submatrix([[]])
    with pytest.raises(ValueError):
        max_submatrix([[1, 2], [3]])


# ---------- product follow-up ----------
def _brute_product(nums):
    best = None
    for i in range(len(nums)):
        p = 1
        for j in range(i, len(nums)):
            p *= nums[j]
            best = p if best is None else max(best, p)
    return best


def test_max_product_subarray():
    assert max_product_subarray([2, 3, -2, 4]) == 6
    assert max_product_subarray([-2, 0, -1]) == 0
    assert max_product_subarray([-2, 3, -4]) == 24         # two negatives make a positive
    assert max_product_subarray([-3]) == -3
    for _ in range(1000):
        nums = [R.randint(-4, 4) for _ in range(R.randint(1, 9))]
        assert max_product_subarray(nums) == _brute_product(nums)


# ---------- image ----------
def test_centering_is_exact_and_has_both_signs():
    g = [[10, 10], [10, 250]]
    c = centre(g)
    assert sum(map(sum, c)) == 0                           # exactly zero-mean in integers
    assert min(map(min, c)) < 0 < max(map(max, c))


def test_all_positive_grid_without_centering_would_be_whole_grid_but_centred_is_not():
    g = [[10] * 6 for _ in range(6)]
    g[2][3] = g[2][4] = g[3][3] = g[3][4] = 200
    _, t, l, b, r = brightest_region_of_grid(g)
    assert (t, l, b, r) == (2, 3, 3, 4)


def test_uniform_image_has_no_bright_region_but_still_returns_one_pixel():
    _, t, l, b, r = brightest_region_of_grid([[7] * 4 for _ in range(4)])
    assert (t, l, b, r) == (0, 0, 0, 0)                    # all centred values are 0: shortest, earliest


def _iou(a, b):
    ix = max(0, min(a[2], b[2]) - max(a[0], b[0])); iy = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter)


def test_finds_the_known_blob_in_a_generated_image():
    PIL = pytest.importorskip("PIL")
    from make_sample import BLOB, make
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, "s.png"), os.path.join(d, "o.png")
        make(src)
        region, (w, h) = find_brightest(src, max_side=160)         # downscaled: tests the coordinate mapping
        assert (w, h) == (320, 240)
        assert _iou((region.left, region.top, region.right, region.bottom), BLOB) > 0.85
        draw_region(src, dst, region)
        assert os.path.getsize(dst) > 0


def test_find_brightest_validates_arguments(tmp_path):
    pytest.importorskip("PIL")
    from make_sample import make
    p = str(tmp_path / "s.png"); make(p, w=40, h=30)
    with pytest.raises(ValueError):
        find_brightest(p, max_side=0)
    with pytest.raises(Exception):
        find_brightest(str(tmp_path / "missing.png"))


def test_gradient_background_fools_plain_mean_centring_and_shift_fixes_it():
    """Documented behaviour: max-SUM favours a big mildly-bright area over a small very bright one."""
    pytest.importorskip("PIL")
    from make_sample import BLOB, make
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "g.png")
        make(src, gradient=100)
        plain, _ = find_brightest(src, max_side=160)
        assert _iou((plain.left, plain.top, plain.right, plain.bottom), BLOB) < 0.3       # swallowed the bright side
        tight, _ = find_brightest(src, max_side=160, shift=60)
        assert _iou((tight.left, tight.top, tight.right, tight.bottom), BLOB) > 0.8
