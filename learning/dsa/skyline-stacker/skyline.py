"""Skyline Stacker: longest strictly-narrowing chain of boxes (LIS variant).

Boxes are (width, height) in input order; a stack is a subsequence whose widths are
strictly decreasing from bottom to top. Returns the chain with the most boxes.
Height only rides along; tallest-by-total-height is a different (weighted) problem.
"""
from __future__ import annotations

from bisect import bisect_left
from typing import Sequence

Box = tuple[int, int]


def stack_quadratic(boxes: Sequence[Box]) -> list[Box]:
    """O(n^2) DP with parent pointers."""
    n = len(boxes)
    if n == 0:
        return []
    dp = [1] * n
    parent = [-1] * n
    for i in range(n):
        for j in range(i):
            if boxes[j][0] > boxes[i][0] and dp[j] + 1 > dp[i]:
                dp[i], parent[i] = dp[j] + 1, j
    return _walk(boxes, parent, max(range(n), key=dp.__getitem__))


def stack_fast(boxes: Sequence[Box]) -> list[Box]:
    """O(n log n) patience sorting.

    Strictly decreasing widths == strictly increasing negated widths, so we keep
    tails[k] = smallest possible last (negated) value of a chain of length k+1, and
    bisect_left: it finds the first tail >= x, so an equal width REPLACES instead of
    extending (ties don't count). bisect_right would allow equal widths (non-strict).
    tails is not a real chain, so reconstruction needs tail_idx[k] (which box sits in
    slot k) and parent[i] (tail_idx[k-1] at the moment box i was placed).
    """
    if not boxes:
        return []
    tails: list[int] = []
    tail_idx: list[int] = []
    parent = [-1] * len(boxes)
    for i, (w, _) in enumerate(boxes):
        x = -w
        k = bisect_left(tails, x)
        if k == len(tails):
            tails.append(x)
            tail_idx.append(i)
        else:
            tails[k] = x
            tail_idx[k] = i
        parent[i] = tail_idx[k - 1] if k > 0 else -1
    return _walk(boxes, parent, tail_idx[-1])


def _walk(boxes: Sequence[Box], parent: list[int], end: int) -> list[Box]:
    chain = []
    while end != -1:
        chain.append(boxes[end])
        end = parent[end]
    return chain[::-1]  # bottom -> top
