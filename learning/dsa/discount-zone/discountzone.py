"""DiscountZone: a segment tree with lazy propagation for range-add and range-sum.

Use case: prices[i] for i in a catalogue; "add -5 to items 100..400" (a discount zone) and "total value of items 50..300"
both run in O(log n) instead of O(n).  Indices are 0-based and INCLUSIVE on both ends.
"""
from __future__ import annotations

from typing import Iterable


class DiscountZone:
    def __init__(self, values: Iterable[int]) -> None:
        self._n = 0
        vals = list(values)
        self._n = len(vals)
        size = max(1, self._n)
        self._sum = [0] * (4 * size)
        self._lazy = [0] * (4 * size)                 # pending add for the WHOLE segment, not yet pushed to children
        if self._n:
            self._build(1, 0, self._n - 1, vals)

    def __len__(self) -> int:
        return self._n

    def _build(self, node: int, lo: int, hi: int, vals: list[int]) -> None:
        if lo == hi:
            self._sum[node] = vals[lo]
            return
        mid = (lo + hi) // 2
        self._build(2 * node, lo, mid, vals)
        self._build(2 * node + 1, mid + 1, hi, vals)
        self._sum[node] = self._sum[2 * node] + self._sum[2 * node + 1]

    def _apply(self, node: int, lo: int, hi: int, delta: int) -> None:
        self._sum[node] += delta * (hi - lo + 1)
        self._lazy[node] += delta

    def _push(self, node: int, lo: int, hi: int) -> None:
        d = self._lazy[node]
        if d:
            mid = (lo + hi) // 2
            self._apply(2 * node, lo, mid, d)
            self._apply(2 * node + 1, mid + 1, hi, d)
            self._lazy[node] = 0

    def _check(self, l: int, r: int) -> None:
        if not (0 <= l <= r < self._n):
            raise IndexError(f"range [{l}, {r}] outside 0..{self._n - 1} or reversed")

    def range_add(self, l: int, r: int, delta: int) -> None:
        self._check(l, r)
        self._add(1, 0, self._n - 1, l, r, delta)

    def _add(self, node: int, lo: int, hi: int, l: int, r: int, delta: int) -> None:
        if r < lo or hi < l:
            return
        if l <= lo and hi <= r:
            self._apply(node, lo, hi, delta)
            return
        self._push(node, lo, hi)
        mid = (lo + hi) // 2
        self._add(2 * node, lo, mid, l, r, delta)
        self._add(2 * node + 1, mid + 1, hi, l, r, delta)
        self._sum[node] = self._sum[2 * node] + self._sum[2 * node + 1]

    def range_sum(self, l: int, r: int) -> int:
        self._check(l, r)
        return self._query(1, 0, self._n - 1, l, r)

    def _query(self, node: int, lo: int, hi: int, l: int, r: int) -> int:
        if r < lo or hi < l:
            return 0
        if l <= lo and hi <= r:
            return self._sum[node]
        self._push(node, lo, hi)
        mid = (lo + hi) // 2
        return self._query(2 * node, lo, mid, l, r) + self._query(2 * node + 1, mid + 1, hi, l, r)

    def get(self, i: int) -> int:
        return self.range_sum(i, i)

    def to_list(self) -> list[int]:
        return [self.get(i) for i in range(self._n)] if self._n else []


class Naive:
    """O(n) per operation; the oracle and the benchmark baseline."""
    def __init__(self, values: Iterable[int]) -> None:
        self.a = list(values)

    def range_add(self, l: int, r: int, delta: int) -> None:
        for i in range(l, r + 1):
            self.a[i] += delta

    def range_sum(self, l: int, r: int) -> int:
        return sum(self.a[l:r + 1])
