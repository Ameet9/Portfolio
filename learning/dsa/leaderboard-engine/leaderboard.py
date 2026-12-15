"""Live leaderboard on Fenwick trees (Binary Indexed Trees), 1-indexed.

Players have integer scores in [0, max_score]. Two Fenwick trees are indexed by SCORE VALUE:
one counts players per score, one sums score mass per score. Every operation is then O(log M)
where M = max_score + 1, independent of how many players there are.
"""
from __future__ import annotations

from typing import Iterable, Optional


class Fenwick:
    """tree[i] holds the sum of the range (i - lowbit(i), i], where lowbit(i) = i & -i."""

    def __init__(self, size: int) -> None:
        if size < 1:
            raise ValueError("size must be >= 1")
        self.n = size
        self.tree = [0] * (size + 1)          # index 0 unused: lowbit(0) == 0 would loop forever

    @classmethod
    def from_values(cls, values: Iterable[int]) -> "Fenwick":
        """O(n) build: push each node's total into its parent instead of n separate updates."""
        vals = list(values)
        f = cls(len(vals))
        for i, v in enumerate(vals, 1):
            f.tree[i] += v
            parent = i + (i & -i)
            if parent <= f.n:
                f.tree[parent] += f.tree[i]
        return f

    def update(self, i: int, delta: int) -> None:
        if not 1 <= i <= self.n:
            raise IndexError(i)
        while i <= self.n:
            self.tree[i] += delta
            i += i & -i                       # climb to the next range that contains i

    def prefix(self, i: int) -> int:
        """Sum of positions 1..i (i = 0 gives 0)."""
        if not 0 <= i <= self.n:
            raise IndexError(i)
        total = 0
        while i > 0:
            total += self.tree[i]
            i -= i & -i                       # strip the lowest set bit: next disjoint range
        return total

    def find_by_count(self, k: int) -> int:
        """Smallest index p with prefix(p) >= k (k >= 1, values non-negative). Binary descent, O(log n)."""
        pos, step = 0, 1 << self.n.bit_length()
        while step:
            nxt = pos + step
            if nxt <= self.n and self.tree[nxt] < k:
                pos = nxt
                k -= self.tree[nxt]
            step >>= 1
        return pos + 1


class Leaderboard:
    def __init__(self, max_score: int = 1_000_000) -> None:
        if max_score < 0:
            raise ValueError("max_score must be >= 0")
        self.max_score = max_score
        self._counts = Fenwick(max_score + 1)   # slot = score + 1
        self._sums = Fenwick(max_score + 1)
        self._scores: dict[str, int] = {}

    def __len__(self) -> int:
        return len(self._scores)

    def _check(self, score: int) -> None:
        if isinstance(score, bool) or not isinstance(score, int) or not 0 <= score <= self.max_score:
            raise ValueError(f"score must be an integer in [0, {self.max_score}]")

    def _apply(self, score: int, sign: int) -> None:
        self._counts.update(score + 1, sign)
        self._sums.update(score + 1, sign * score)

    def set_score(self, player: str, score: int) -> None:
        """Insert or change a player's score: remove from the old bucket, add to the new."""
        self._check(score)
        old = self._scores.get(player)
        if old is not None:
            self._apply(old, -1)
        self._scores[player] = score
        self._apply(score, +1)

    def remove(self, player: str) -> None:
        self._apply(self._scores.pop(player), -1)       # KeyError if unknown

    def score(self, player: str) -> int:
        return self._scores[player]

    def rank(self, player: str) -> int:
        """Competition rank: 1 + number of players with a strictly higher score (ties share a rank)."""
        s = self._scores[player]
        return 1 + len(self) - self._counts.prefix(s + 1)

    def sum_of_bottom(self, m: int) -> int:
        """Total score of the m lowest players. Tie-breaking can't change this sum."""
        n = len(self)
        if not 0 <= m <= n:
            raise ValueError(f"m must be in [0, {n}]")
        if m == 0:
            return 0
        slot = self._counts.find_by_count(m)            # boundary score bucket (slot = score + 1)
        below_count = self._counts.prefix(slot - 1)
        return self._sums.prefix(slot - 1) + (m - below_count) * (slot - 1)

    def total_below_rank(self, rank: int) -> int:
        """Sum of scores of everyone positioned after `rank` in the ordering (rank 1 = best)."""
        n = len(self)
        if not 0 <= rank <= n:
            raise ValueError(f"rank must be in [0, {n}]")
        return self.sum_of_bottom(n - rank)

    def top_k_sum(self, k: int) -> int:
        n = len(self)
        if not 0 <= k <= n:
            raise ValueError(f"k must be in [0, {n}]")
        return self.sum_of_bottom(n) - self.sum_of_bottom(n - k)

    def kth_best_score(self, k: int) -> Optional[int]:
        n = len(self)
        if not 1 <= k <= n:
            return None
        return self._counts.find_by_count(n - k + 1) - 1


class BruteLeaderboard:
    """Oracle: sorts on every query."""

    def __init__(self) -> None:
        self._scores: dict[str, int] = {}

    def __len__(self) -> int:
        return len(self._scores)

    def set_score(self, p: str, s: int) -> None:
        self._scores[p] = s

    def remove(self, p: str) -> None:
        del self._scores[p]

    def rank(self, p: str) -> int:
        return 1 + sum(v > self._scores[p] for v in self._scores.values())

    def total_below_rank(self, rank: int) -> int:
        return sum(sorted(self._scores.values(), reverse=True)[rank:])

    def top_k_sum(self, k: int) -> int:
        return sum(sorted(self._scores.values(), reverse=True)[:k])

    def kth_best_score(self, k: int) -> Optional[int]:
        v = sorted(self._scores.values(), reverse=True)
        return v[k - 1] if 1 <= k <= len(v) else None
