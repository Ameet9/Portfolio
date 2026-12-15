"""Kadane's algorithm and its 2D extension (maximum-sum submatrix).

Conventions (stated up front, as an interviewer would want):
  * the subarray / submatrix must be NON-EMPTY; empty input raises ValueError
  * if every value is negative the answer is the single least-negative element
  * ties go to the earliest (smallest start, then shortest) region found
"""
from __future__ import annotations

from typing import Sequence

Matrix = Sequence[Sequence[int]]


def kadane(nums: Sequence[int]) -> tuple[int, int, int]:
    """Return (best_sum, start, end) with `end` inclusive. O(n) time, O(1) space."""
    if len(nums) == 0:
        raise ValueError("kadane needs at least one element")
    best = cur = nums[0]
    best_start = best_end = cur_start = 0
    for i in range(1, len(nums)):
        if cur <= 0:                      # a non-positive prefix cannot help: restart here (keeps regions short)
            cur, cur_start = nums[i], i
        else:
            cur += nums[i]
        if cur > best:
            best, best_start, best_end = cur, cur_start, i
    return best, best_start, best_end


def brute_force_1d(nums: Sequence[int]) -> int:
    """O(n^3) oracle: sum every [i, j] from scratch. Returns just the best sum."""
    if len(nums) == 0:
        raise ValueError("needs at least one element")
    return max(sum(nums[i:j + 1]) for i in range(len(nums)) for j in range(i, len(nums)))


def max_submatrix(matrix: Matrix) -> tuple[int, int, int, int, int]:
    """Return (best_sum, top, left, bottom, right), bounds inclusive.

    Fix a (top, bottom) pair, collapse the rows between them into column sums, run 1D Kadane.
    O(R^2 * C). If the matrix is taller than wide we transpose first, so the quadratic factor
    is on the SMALLER side: O(min(R,C)^2 * max(R,C)).
    """
    rows, cols = _shape(matrix)
    if rows > cols:
        t = [[matrix[r][c] for r in range(rows)] for c in range(cols)]
        s, top, left, bottom, right = _max_submatrix_wide(t, cols, rows)
        return s, left, top, right, bottom          # swap axes back
    return _max_submatrix_wide(matrix, rows, cols)


def _max_submatrix_wide(m: Matrix, rows: int, cols: int) -> tuple[int, int, int, int, int]:
    best = None
    for top in range(rows):
        col_sums = [0] * cols
        for bottom in range(top, rows):
            row = m[bottom]
            for c in range(cols):
                col_sums[c] += row[c]
            s, left, right = kadane(col_sums)
            if best is None or s > best[0]:
                best = (s, top, left, bottom, right)
    assert best is not None
    return best


def brute_force_2d(matrix: Matrix) -> int:
    """O(R^2 C^2) oracle using a 2D prefix-sum table. Returns just the best sum."""
    rows, cols = _shape(matrix)
    p = [[0] * (cols + 1) for _ in range(rows + 1)]
    for r in range(rows):
        for c in range(cols):
            p[r + 1][c + 1] = matrix[r][c] + p[r][c + 1] + p[r + 1][c] - p[r][c]
    best = None
    for r1 in range(rows):
        for r2 in range(r1, rows):
            for c1 in range(cols):
                for c2 in range(c1, cols):
                    s = p[r2 + 1][c2 + 1] - p[r1][c2 + 1] - p[r2 + 1][c1] + p[r1][c1]
                    if best is None or s > best:
                        best = s
    assert best is not None
    return best


def rect_sum(matrix: Matrix, top: int, left: int, bottom: int, right: int) -> int:
    return sum(matrix[r][c] for r in range(top, bottom + 1) for c in range(left, right + 1))


def _shape(matrix: Matrix) -> tuple[int, int]:
    if len(matrix) == 0 or len(matrix[0]) == 0:
        raise ValueError("matrix must be non-empty")
    cols = len(matrix[0])
    if any(len(r) != cols for r in matrix):
        raise ValueError("matrix must be rectangular")
    return len(matrix), cols


def max_product_subarray(nums: Sequence[int]) -> int:
    """The follow-up: negatives flip sign, so track the running max AND min product."""
    if len(nums) == 0:
        raise ValueError("needs at least one element")
    best = hi = lo = nums[0]
    for x in nums[1:]:
        cands = (x, hi * x, lo * x)
        hi, lo = max(cands), min(cands)
        best = max(best, hi)
    return best
