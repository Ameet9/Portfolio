"""MedianMerge: the median of two sorted arrays by binary-searching a PARTITION, in O(log min(m, n)).

Idea: the median splits the combined data into a left half and a right half of (almost) equal size. Choose how many
elements `i` of A go left; then B must contribute j = (m + n + 1) // 2 - i. The cut is valid when
    A[i-1] <= B[j]   and   B[j-1] <= A[i]
(sentinels: -inf before the start, +inf after the end, so cuts at the edges are always "valid" on that side).
"""
from __future__ import annotations

import math
from typing import Sequence

Num = float


def median_bruteforce(a: Sequence[Num], b: Sequence[Num]) -> float:
    """O(m+n): merge and take the middle. Used as the oracle in the tests."""
    merged: list[Num] = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            merged.append(a[i]); i += 1
        else:
            merged.append(b[j]); j += 1
    merged += a[i:]; merged += b[j:]
    if not merged:
        raise ValueError("both arrays are empty")
    mid = len(merged) // 2
    return float(merged[mid]) if len(merged) % 2 else (merged[mid - 1] + merged[mid]) / 2


def _check_sorted(x: Sequence[Num], name: str) -> None:
    for k, v in enumerate(x):
        if isinstance(v, bool) or not isinstance(v, (int, float)) or math.isnan(v):
            raise ValueError(f"{name}[{k}] is not a real number: {v!r}")
        if k and x[k - 1] > v:
            raise ValueError(f"{name} is not sorted at index {k}")


def median_sorted_arrays(a: Sequence[Num], b: Sequence[Num], *, validate: bool = True) -> float:
    """Median of two sorted sequences. `validate=True` (default) first checks sortedness and types, which costs O(m+n):
    pass validate=False when the caller already guarantees sorted input to get the true O(log min(m, n))."""
    if validate:
        _check_sorted(a, "a"); _check_sorted(b, "b")
    if len(a) > len(b):
        a, b = b, a                                   # always search the SMALLER array: keeps j in range, gives log(min)
    m, n = len(a), len(b)
    if m + n == 0:
        raise ValueError("both arrays are empty")
    half = (m + n + 1) // 2
    lo, hi = 0, m                                     # i can be 0..m (take none .. all of a into the left half)
    while lo <= hi:
        i = (lo + hi) // 2
        j = half - i
        a_left = a[i - 1] if i > 0 else -math.inf
        a_right = a[i] if i < m else math.inf
        b_left = b[j - 1] if j > 0 else -math.inf
        b_right = b[j] if j < n else math.inf
        if a_left <= b_right and b_left <= a_right:   # valid cut: everything on the left <= everything on the right
            left_max = max(a_left, b_left)
            if (m + n) % 2:
                return float(left_max)
            return (left_max + min(a_right, b_right)) / 2
        if a_left > b_right:
            hi = i - 1                                # took too many from a: move the cut left
        else:
            lo = i + 1                                # took too few from a
    raise AssertionError("unreachable for sorted input")


def kth_smallest(a: Sequence[Num], b: Sequence[Num], k: int) -> Num:
    """The generalisation: k-th smallest (1-based) of two sorted arrays, O(log k), no merged list."""
    _check_sorted(a, "a"); _check_sorted(b, "b")
    if not 1 <= k <= len(a) + len(b):
        raise ValueError("k out of range")
    ia = ib = 0
    while True:
        if ia == len(a):
            return b[ib + k - 1]
        if ib == len(b):
            return a[ia + k - 1]
        if k == 1:
            return min(a[ia], b[ib])
        step = k // 2
        ja, jb = min(ia + step, len(a)), min(ib + step, len(b))
        if a[ja - 1] <= b[jb - 1]:                    # a's first `step` elements cannot contain the k-th: discard them
            k -= ja - ia; ia = ja
        else:
            k -= jb - ib; ib = jb
