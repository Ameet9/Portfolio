"""Mo's algorithm: answer many offline range queries "most frequent value in a[l..r]" in O((n+q)·sqrt(n))."""
from __future__ import annotations

import math
from collections import Counter

Query = tuple[int, int]  # inclusive (l, r)


def validate(a: list[int], queries: list[Query]) -> None:
    for l, r in queries:
        if not (0 <= l <= r < len(a)):
            raise IndexError(f"query ({l}, {r}) out of range for length {len(a)}")


def brute_force(a: list[int], queries: list[Query]) -> list[tuple[int, int]]:
    """For each query: (highest frequency, smallest value having it). The oracle."""
    validate(a, queries)
    out = []
    for l, r in queries:
        c = Counter(a[l : r + 1])
        top = max(c.values())
        out.append((top, min(v for v, k in c.items() if k == top)))
    return out


class _Window:
    """Counts of each value and counts of counts, so the max frequency updates in O(1) for add AND remove."""

    def __init__(self, a: list[int]) -> None:
        self.a = a
        self.freq: dict[int, int] = {}
        self.of_freq: dict[int, int] = {}  # frequency -> how many values have it (kept fresh so the max can drop)
        self.max_freq = 0

    def add(self, i: int) -> None:
        v = self.a[i]
        f = self.freq.get(v, 0)
        if f:
            self.of_freq[f] -= 1
        self.freq[v] = f + 1
        self.of_freq[f + 1] = self.of_freq.get(f + 1, 0) + 1
        if f + 1 > self.max_freq:
            self.max_freq = f + 1

    def remove(self, i: int) -> None:
        v = self.a[i]
        f = self.freq[v]
        self.of_freq[f] -= 1
        if f == self.max_freq and self.of_freq[f] == 0:
            self.max_freq -= 1  # the last value at the top frequency just dropped one level
        if f == 1:
            del self.freq[v]
        else:
            self.freq[v] = f - 1
            self.of_freq[f - 1] = self.of_freq.get(f - 1, 0) + 1

    def mode_value(self) -> int:
        """Smallest value with the maximum frequency (O(distinct) - only evaluated once per query)."""
        return min(v for v, f in self.freq.items() if f == self.max_freq)


def block_size(n: int, q: int) -> int:
    """sqrt(n) balances L-pointer movement (<= B per query) against R-pointer movement (n per block, n/B blocks)."""
    return max(1, int(n / math.sqrt(max(q, 1))) or 1)


def mo_answer(a: list[int], queries: list[Query], block: int | None = None, odd_even: bool = True) -> tuple[list[tuple[int, int]], int]:
    """Returns (answers in the original query order, total pointer moves)."""
    validate(a, queries)
    if not queries:
        return [], 0
    B = block if block is not None else block_size(len(a), len(queries))
    if B < 1:
        raise ValueError("block size must be >= 1")

    def key(i: int) -> tuple[int, int]:
        l, r = queries[i]
        b = l // B
        return (b, r if (not odd_even or b % 2 == 0) else -r)  # alternate R direction per block: halves the sweeps

    order = sorted(range(len(queries)), key=key)
    w = _Window(a)
    cur_l, cur_r = 0, -1  # empty window
    moves = 0
    answers: list[tuple[int, int] | None] = [None] * len(queries)
    for qi in order:
        l, r = queries[qi]
        while cur_l > l:  # grow first, shrink second, so the window never becomes "negative"
            cur_l -= 1
            w.add(cur_l)
            moves += 1
        while cur_r < r:
            cur_r += 1
            w.add(cur_r)
            moves += 1
        while cur_l < l:
            w.remove(cur_l)
            cur_l += 1
            moves += 1
        while cur_r > r:
            w.remove(cur_r)
            cur_r -= 1
            moves += 1
        answers[qi] = (w.max_freq, w.mode_value())
    return [x for x in answers if x is not None], moves
