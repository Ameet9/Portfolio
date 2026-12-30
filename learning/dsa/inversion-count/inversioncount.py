"""InversionCount: how unsorted is an array? An inversion is a pair i < j with a[i] > a[j] (strict).

  brute_force      O(n^2)            the oracle
  merge_count      O(n log n)        merge sort that counts while merging; returns (sorted, inversions)
  fenwick_count    O(n log n)        BIT over value ranks, scanned right-to-left (the other classic)
  kendall_tau      O(n log n)        pairs two rankings disagree on, via inversions of one relative to the other
  min_adjacent_swaps                 equals the inversion count
Iterative bottom-up merge sort: no recursion limit trouble on 10^6 elements.
"""
from __future__ import annotations

from typing import Hashable, Sequence, TypeVar

T = TypeVar("T")


def brute_force(a: Sequence) -> int:
    n = len(a)
    return sum(1 for i in range(n) for j in range(i + 1, n) if a[i] > a[j])


def merge_count(a: Sequence[T]) -> tuple[list[T], int]:
    """Returns (sorted copy, inversion count). Input is not modified."""
    src = list(a)
    n = len(src)
    dst = [None] * n
    inv = 0
    width = 1
    while width < n:
        for lo in range(0, n, 2 * width):
            mid, hi = min(lo + width, n), min(lo + 2 * width, n)
            i, j, k = lo, mid, lo
            while i < mid and j < hi:
                if src[j] < src[i]:                          # STRICT: equal elements are not inversions, so on a tie take the LEFT
                    dst[k] = src[j]
                    inv += mid - i                           # src[j] jumps over every remaining left element: all are > src[j]
                    j += 1
                else:
                    dst[k] = src[i]
                    i += 1
                k += 1
            while i < mid:
                dst[k] = src[i]; i += 1; k += 1
            while j < hi:
                dst[k] = src[j]; j += 1; k += 1
        src, dst = dst, src
        width *= 2
    return src, inv                                          # type: ignore[return-value]


def count_inversions(a: Sequence) -> int:
    return merge_count(a)[1]


def fenwick_count(a: Sequence) -> int:
    """Rank-compress values, then for each element (right to left) count how many STRICTLY smaller values were already seen."""
    ranks = {v: r for r, v in enumerate(sorted(set(a)), start=1)}
    tree = [0] * (len(ranks) + 1)
    inv = 0
    for v in reversed(a):
        r = ranks[v] - 1                                     # strictly smaller ranks only
        while r > 0:
            inv += tree[r]
            r -= r & -r
        r = ranks[v]
        while r < len(tree):
            tree[r] += 1
            r += r & -r
    return inv


def min_adjacent_swaps(a: Sequence) -> int:
    """Each adjacent swap removes exactly one inversion, and a sort needs to remove all of them."""
    return count_inversions(a)


def kendall_tau_distance(r1: Sequence[Hashable], r2: Sequence[Hashable]) -> int:
    """Number of item pairs ranked in opposite order by two rankings (best-first lists of the same distinct items)."""
    if len(r1) != len(set(r1)) or len(r2) != len(set(r2)):
        raise ValueError("rankings must not contain duplicates")
    if set(r1) != set(r2):
        raise ValueError("rankings must contain the same items")
    pos2 = {item: i for i, item in enumerate(r2)}
    return count_inversions([pos2[x] for x in r1])


def kendall_tau_correlation(r1: Sequence[Hashable], r2: Sequence[Hashable]) -> float:
    """+1 identical, -1 reversed, ~0 unrelated. tau = 1 - 2*d / (n(n-1)/2)."""
    n = len(r1)
    d = kendall_tau_distance(r1, r2)
    pairs = n * (n - 1) // 2
    return 1.0 if pairs == 0 else 1 - 2 * d / pairs
