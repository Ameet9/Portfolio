"""Trapping Rain Water four ways. Rule: water above bar i = max(0, min(maxLeft(i), maxRight(i)) - h[i]),
where maxLeft/maxRight include bar i itself."""
from __future__ import annotations

from typing import Sequence


def _check(h: Sequence[int]) -> None:
    for x in h:
        if isinstance(x, bool) or not isinstance(x, int) or x < 0:
            raise ValueError("heights must be non-negative integers")


def brute(h: Sequence[int]) -> int:
    """O(n^2) time, O(1) space: rescan both sides for every bar. States the rule plainly."""
    _check(h)
    return sum(min(max(h[: i + 1]), max(h[i:])) - h[i] for i in range(len(h)))


def prefix_suffix(h: Sequence[int]) -> int:
    """O(n) time, O(n) space: precompute running maxima instead of rescanning."""
    _check(h)
    n = len(h)
    if n == 0:
        return 0
    left, right = [0] * n, [0] * n
    left[0] = h[0]
    for i in range(1, n):
        left[i] = max(left[i - 1], h[i])
    right[-1] = h[-1]
    for i in range(n - 2, -1, -1):
        right[i] = max(right[i + 1], h[i])
    return sum(min(left[i], right[i]) - h[i] for i in range(n))


def two_pointer(h: Sequence[int]) -> int:
    """O(n) time, O(1) space.

    Invariant: if left_max <= right_max, bar `lo` is bounded by left_max: a wall at least
    as tall as left_max exists on its right (right_max, or something at/after hi), so the
    true min(maxLeft, maxRight) for `lo` is left_max, and its water is final. Symmetric otherwise.
    """
    _check(h)
    lo, hi = 0, len(h) - 1
    left_max = right_max = water = 0
    while lo <= hi:
        if left_max <= right_max:
            left_max = max(left_max, h[lo])
            water += left_max - h[lo]
            lo += 1
        else:
            right_max = max(right_max, h[hi])
            water += right_max - h[hi]
            hi -= 1
    return water


def mono_stack(h: Sequence[int]) -> int:
    """O(n) time, O(n) space. Stack of indices with non-increasing heights. A taller bar closes
    valleys: pop the floor, and the new stack top and current bar are the two walls. Water is added
    layer by layer (width x bounded height), not per bar."""
    _check(h)
    stack: list[int] = []
    water = 0
    for i, height in enumerate(h):
        while stack and height > h[stack[-1]]:
            floor = h[stack.pop()]
            if not stack:
                break                       # no left wall: water would spill out
            width = i - stack[-1] - 1
            water += width * (min(h[stack[-1]], height) - floor)
        stack.append(i)
    return water


def render(h: Sequence[int]) -> str:
    """ASCII picture: # wall, ~ trapped water."""
    _check(h)
    if not h:
        return ""
    n = len(h)
    left = [0] * n
    right = [0] * n
    for i in range(n):
        left[i] = max(left[i - 1], h[i]) if i else h[i]
    for i in range(n - 1, -1, -1):
        right[i] = max(right[i + 1], h[i]) if i < n - 1 else h[i]
    rows = []
    for level in range(max(h), 0, -1):
        rows.append("".join("#" if h[i] >= level else "~" if min(left[i], right[i]) >= level else " " for i in range(n)))
    return "\n".join(rows)
