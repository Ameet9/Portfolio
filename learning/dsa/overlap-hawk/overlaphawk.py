"""OverlapHawk: an interval tree (BST by start, each node stores the max end of its subtree).

Intervals are CLOSED: [1, 3] and [3, 5] overlap (they share the point 3).
The tree is a treap (random priorities, split/merge) so it stays balanced in expectation without AVL rotation code.
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Iterator, Optional

Interval = tuple[int, int]


def _check(lo: int, hi: int) -> None:
    if lo > hi:
        raise ValueError(f"invalid interval: start {lo} > end {hi}")


@dataclass
class _Node:
    lo: int
    hi: int
    prio: float
    left: Optional["_Node"] = None
    right: Optional["_Node"] = None
    max_hi: int = 0
    size: int = 1

    def __post_init__(self) -> None:
        self.max_hi = self.hi


def _pull(n: _Node) -> _Node:
    n.max_hi = n.hi
    n.size = 1
    for c in (n.left, n.right):
        if c is not None:
            n.max_hi = max(n.max_hi, c.max_hi)
            n.size += c.size
    return n


def _key(n: _Node) -> Interval:
    return (n.lo, n.hi)


def _split(n: Optional[_Node], key: Interval) -> tuple[Optional[_Node], Optional[_Node]]:
    """Split into (< key) and (>= key)."""
    if n is None:
        return None, None
    if _key(n) < key:
        a, b = _split(n.right, key)
        n.right = a
        return _pull(n), b
    a, b = _split(n.left, key)
    n.left = b
    return a, _pull(n)


def _merge(a: Optional[_Node], b: Optional[_Node]) -> Optional[_Node]:
    if a is None:
        return b
    if b is None:
        return a
    if a.prio > b.prio:
        a.right = _merge(a.right, b)
        return _pull(a)
    b.left = _merge(a, b.left)
    return _pull(b)


class IntervalTree:
    """Multiset of closed integer intervals."""

    def __init__(self, seed: int | None = None) -> None:
        self._root: Optional[_Node] = None
        self._rng = random.Random(seed)
        self.visited = 0                               # nodes touched by the last all_overlaps (lets tests prove pruning)

    def __len__(self) -> int:
        return self._root.size if self._root else 0

    def insert(self, lo: int, hi: int) -> None:
        _check(lo, hi)
        a, b = _split(self._root, (lo, hi))
        self._root = _merge(_merge(a, _Node(lo, hi, self._rng.random())), b)

    def remove(self, lo: int, hi: int) -> bool:
        """Remove ONE copy; False if absent."""
        _check(lo, hi)
        a, rest = _split(self._root, (lo, hi))
        mid, c = _split(rest, (lo, hi + 1))          # exactly the nodes equal to (lo, hi)
        if mid is None:
            self._root = _merge(a, c)
            return False
        self._root = _merge(_merge(a, _merge(mid.left, mid.right)), c)   # drop the mid root, keep its duplicates
        return True

    def any_overlap(self, lo: int, hi: int) -> Optional[Interval]:
        """First overlapping interval found in O(log n), or None. The classic CLRS search."""
        _check(lo, hi)
        n = self._root
        while n is not None:
            if n.lo <= hi and lo <= n.hi:
                return (n.lo, n.hi)
            if n.left is not None and n.left.max_hi >= lo:
                n = n.left
            else:
                n = n.right
        return None

    def all_overlaps(self, lo: int, hi: int) -> list[Interval]:
        """Every overlapping interval, sorted by (start, end). O(k + log n)."""
        _check(lo, hi)
        self.visited = 0
        return list(self._collect(lo, hi))             # in-order walk: already sorted by (start, end)

    def _collect(self, lo: int, hi: int) -> Iterator[Interval]:
        def walk(n: Optional[_Node]) -> Iterator[Interval]:
            if n is None:
                return
            self.visited += 1
            if n.max_hi < lo:
                return
            yield from walk(n.left)
            if n.lo > hi:
                return                                 # this and everything right of it starts too late
            if lo <= n.hi:
                yield (n.lo, n.hi)
            yield from walk(n.right)
        return walk(self._root)

    def __iter__(self) -> Iterator[Interval]:
        def walk(n: Optional[_Node]) -> Iterator[Interval]:
            if n is not None:
                yield from walk(n.left)
                yield (n.lo, n.hi)
                yield from walk(n.right)
        return walk(self._root)

    def height(self) -> int:
        def h(n: Optional[_Node]) -> int:
            return 0 if n is None else 1 + max(h(n.left), h(n.right))
        return h(self._root)


def merge_intervals(intervals: list[Interval]) -> list[Interval]:
    """Union of closed intervals (touching intervals merge). Not part of the tree; a handy sanity tool."""
    out: list[list[int]] = []
    for lo, hi in sorted(intervals):
        _check(lo, hi)
        if out and lo <= out[-1][1]:
            out[-1][1] = max(out[-1][1], hi)
        else:
            out.append([lo, hi])
    return [(a, b) for a, b in out]


def find_conflicts(meetings: list[Interval]) -> list[tuple[Interval, Interval]]:
    """Calendar use case: every pair of overlapping meetings (each pair once). O(n log n + k)."""
    t = IntervalTree(seed=0)
    pairs: list[tuple[Interval, Interval]] = []
    for m in sorted(meetings):
        for other in t.all_overlaps(*m):
            pairs.append((other, m))
        t.insert(*m)
    return pairs
