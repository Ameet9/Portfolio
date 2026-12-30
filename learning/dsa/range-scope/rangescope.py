"""RangeScope: range-minimum queries with a Sparse Table (O(1) query, static data) and, for comparison,
a Segment Tree (O(log n) query AND O(log n) point update).

Key idea of the sparse table: min is idempotent (min(x, x) == x), so any range [l, r] can be covered by
TWO power-of-two blocks that may overlap: [l, l + 2^k - 1] and [r - 2^k + 1, r], where 2^k is the largest
power of two that fits in the range. Overlap is harmless for min/max/gcd/and/or but wrong for sum.
"""
from __future__ import annotations

from typing import Callable, Sequence


def _check_array(arr: Sequence) -> None:
    if len(arr) == 0:
        raise ValueError("array must not be empty")
    for x in arr:
        if isinstance(x, bool) or not isinstance(x, (int, float)) or x != x:
            raise ValueError("array must contain only non-NaN numbers")


def _check_range(n: int, l: int, r: int) -> None:
    if not (isinstance(l, int) and isinstance(r, int)) or isinstance(l, bool) or isinstance(r, bool):
        raise TypeError("indices must be integers")
    if not 0 <= l <= r < n:
        raise IndexError(f"invalid range [{l}, {r}] for length {n}")


def brute_range_min(arr: Sequence[float], l: int, r: int) -> float:
    """O(r - l). The correctness oracle."""
    _check_range(len(arr), l, r)
    best = arr[l]
    for i in range(l + 1, r + 1):
        if arr[i] < best:
            best = arr[i]
    return best


class SparseTable:
    """table[k][i] = op over the 2^k elements starting at i. Built in O(n log n); queries are O(1)."""

    def __init__(self, arr: Sequence[float], op: Callable[[float, float], float] = min) -> None:
        _check_array(arr)
        self.op = op
        n = len(arr)
        self.n = n
        self.table = [list(arr)]
        k = 1
        while (1 << k) <= n:
            prev, half = self.table[-1], 1 << (k - 1)
            self.table.append([op(prev[i], prev[i + half]) for i in range(n - (1 << k) + 1)])
            k += 1

    def query(self, l: int, r: int) -> float:
        _check_range(self.n, l, r)
        k = (r - l + 1).bit_length() - 1              # floor(log2(length)) without floating point
        row = self.table[k]
        return self.op(row[l], row[r - (1 << k) + 1])

    def query_index(self, l: int, r: int) -> int:
        """Index of a minimum in [l, r] (leftmost on ties among the two covering blocks' values)."""
        _check_range(self.n, l, r)
        v = self.query(l, r)
        return next(i for i in range(l, r + 1) if self.table[0][i] == v)   # O(length): for illustration only

    @property
    def cells(self) -> int:
        return sum(len(row) for row in self.table)


class SegmentTree:
    """Iterative bottom-up min segment tree: query O(log n), point update O(log n)."""

    def __init__(self, arr: Sequence[float]) -> None:
        _check_array(arr)
        self.n = len(arr)
        self.t = [float("inf")] * self.n + list(arr)
        for i in range(self.n - 1, 0, -1):
            self.t[i] = min(self.t[2 * i], self.t[2 * i + 1])

    def update(self, i: int, value: float) -> None:
        if not 0 <= i < self.n:
            raise IndexError(i)
        i += self.n
        self.t[i] = value
        while i > 1:
            i //= 2
            self.t[i] = min(self.t[2 * i], self.t[2 * i + 1])

    def query(self, l: int, r: int) -> float:
        _check_range(self.n, l, r)
        res = float("inf")
        l += self.n
        r += self.n + 1
        while l < r:
            if l & 1:
                res = min(res, self.t[l]); l += 1
            if r & 1:
                r -= 1; res = min(res, self.t[r])
            l //= 2; r //= 2
        return res
