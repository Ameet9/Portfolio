"""Boyer-Moore majority vote (n/2) and its generalisation to n/k (default n/3).

Both run in O(n) time and O(k) space and work on streams: the first pass only
keeps k-1 candidate/count pairs. The first pass yields *candidates*; a second
pass is required to confirm that they really exceed the threshold.
"""
from __future__ import annotations

from collections import Counter
from typing import Hashable, Iterable, TypeVar

T = TypeVar("T", bound=Hashable)


def find_candidates(items: Iterable[T], k: int = 3) -> dict[T, int]:
    """Pass 1: return at most k-1 candidates that could occur more than n/k times.

    Cancellation: a mismatching element cancels one vote from each of the k-1
    candidates (k distinct elements removed at once). An element occurring more
    than n/k times can't be fully cancelled, so it must survive.
    """
    if k < 2:
        raise ValueError("k must be >= 2")
    counts: dict[T, int] = {}
    for item in items:
        if item in counts:
            counts[item] += 1
        elif len(counts) < k - 1:
            counts[item] = 1
        else:
            for key in list(counts):
                counts[key] -= 1
                if counts[key] == 0:
                    del counts[key]
    return counts


def _verify(data: list[T], candidates: Iterable[T], k: int) -> list[T]:
    """Pass 2: keep only candidates whose true count exceeds len(data) / k."""
    wanted = set(candidates)
    actual = Counter(x for x in data if x in wanted)
    return [c for c in wanted if actual[c] * k > len(data)]


def majority_element(items: Iterable[T]) -> T | None:
    """Element occurring more than n/2 times, or None. Classic two-field version."""
    data = list(items)
    candidate: T | None = None
    count = 0
    for x in data:
        if count == 0:
            candidate = x
        count += 1 if x == candidate else -1
    if candidate is None:
        return None
    return candidate if _verify(data, [candidate], 2) else None


def elements_over_n_k(items: Iterable[T], k: int = 3) -> list[T]:
    """All elements occurring more than n/k times (at most k-1 of them)."""
    data = list(items)
    return _verify(data, find_candidates(data, k), k)


def frequency_map_baseline(items: Iterable[T], k: int = 3) -> list[T]:
    """O(n)-space oracle used for tests and benchmarking."""
    data = list(items)
    return [x for x, c in Counter(data).items() if c * k > len(data)]
