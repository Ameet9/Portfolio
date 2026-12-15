"""Skip list with spans (the structure under Redis sorted sets) and a ZSET-style API on top.

Each node has `forward[i]` (next node on level i) and `span[i]` (how many level-0 nodes that pointer
jumps over). Spans are what make rank queries O(log n) instead of "walk level 0 and count".
Keys are unique and ordered; ZSet uses (score, member) tuples so equal scores order by member.
"""
from __future__ import annotations

import math
import random
from typing import Any, Callable, Iterator


class Node:
    __slots__ = ("key", "forward", "span")

    def __init__(self, key: Any, level: int) -> None:
        self.key = key
        self.forward: list[Node | None] = [None] * level
        self.span: list[int] = [0] * level


class SkipList:
    def __init__(self, max_level: int = 16, p: float = 0.5, rng: random.Random | None = None,
                 level_source: Callable[[], int] | None = None) -> None:
        if not 1 <= max_level <= 64:
            raise ValueError("max_level must be between 1 and 64")
        if not 0 < p < 1:
            raise ValueError("p must be in (0, 1)")
        self.max_level, self.p = max_level, p
        self._rng = rng or random.Random()
        self._level_source = level_source            # test hook: force levels (e.g. the worst case)
        self.head = Node(None, max_level)
        self.level = 1                               # highest level currently in use
        self.length = 0
        self.steps = 0                               # forward moves made by searches (for benchmarking)

    # ---------- levels ----------
    def random_level(self) -> int:
        """1 + number of consecutive 'heads' (probability p each), capped at max_level."""
        if self._level_source:
            return max(1, min(self.max_level, self._level_source()))
        lvl = 1
        while lvl < self.max_level and self._rng.random() < self.p:
            lvl += 1
        return lvl

    # ---------- core operations ----------
    def insert(self, key: Any) -> bool:
        """Insert `key`. Returns False (no change) if it is already present."""
        update: list[Node] = [self.head] * self.max_level
        rank = [0] * self.max_level                  # rank[i] = position of update[i] (head = 0)
        x = self.head
        for i in range(self.level - 1, -1, -1):
            rank[i] = 0 if i == self.level - 1 else rank[i + 1]
            while x.forward[i] is not None and x.forward[i].key < key:
                rank[i] += x.span[i]
                x = x.forward[i]
                self.steps += 1
            update[i] = x
        nxt = x.forward[0]
        if nxt is not None and nxt.key == key:
            return False
        lvl = self.random_level()
        if lvl > self.level:                         # new top levels start as head -> end
            for i in range(self.level, lvl):
                rank[i] = 0
                update[i] = self.head
                self.head.span[i] = self.length
            self.level = lvl
        node = Node(key, lvl)
        for i in range(lvl):                         # splice in on every level the node spans
            node.forward[i] = update[i].forward[i]
            update[i].forward[i] = node
            node.span[i] = update[i].span[i] - (rank[0] - rank[i])
            update[i].span[i] = (rank[0] - rank[i]) + 1
        for i in range(lvl, self.level):             # higher levels now jump over one more node
            update[i].span[i] += 1
        self.length += 1
        return True

    def search(self, key: Any) -> bool:
        x = self.head
        for i in range(self.level - 1, -1, -1):
            while x.forward[i] is not None and x.forward[i].key < key:
                x = x.forward[i]
                self.steps += 1
        nxt = x.forward[0]
        return nxt is not None and nxt.key == key

    def __contains__(self, key: Any) -> bool:
        return self.search(key)

    def delete(self, key: Any) -> bool:
        update: list[Node] = [self.head] * self.max_level
        x = self.head
        for i in range(self.level - 1, -1, -1):
            while x.forward[i] is not None and x.forward[i].key < key:
                x = x.forward[i]
                self.steps += 1
            update[i] = x
        node = x.forward[0]
        if node is None or node.key != key:
            return False
        for i in range(self.level):
            if update[i].forward[i] is node:         # unlink, absorbing the node's span
                update[i].span[i] += node.span[i] - 1
                update[i].forward[i] = node.forward[i]
            else:                                    # this level passed over the node
                update[i].span[i] -= 1
        while self.level > 1 and self.head.forward[self.level - 1] is None:
            self.level -= 1
        self.length -= 1
        return True

    # ---------- order statistics (spans make these O(log n)) ----------
    def rank(self, key: Any) -> int | None:
        """0-based position of `key` in sorted order, or None."""
        traversed = 0
        x = self.head
        for i in range(self.level - 1, -1, -1):
            while x.forward[i] is not None and x.forward[i].key <= key:
                traversed += x.span[i]
                x = x.forward[i]
                self.steps += 1
            if x is not self.head and x.key == key:
                return traversed - 1
        return None

    def kth(self, k: int) -> Any:
        """Key at 0-based position k."""
        if not 0 <= k < self.length:
            raise IndexError(k)
        target, traversed, x = k + 1, 0, self.head
        for i in range(self.level - 1, -1, -1):
            while x.forward[i] is not None and traversed + x.span[i] <= target:
                traversed += x.span[i]
                x = x.forward[i]
            if traversed == target:
                return x.key
        raise AssertionError("unreachable: span invariant broken")

    def iter_from(self, before: Callable[[Any], bool]) -> Iterator[Any]:
        """Yield keys in order, starting at the first key for which `before(key)` is False.
        `before` must be monotone (True for a prefix of the order). Seeks in O(log n)."""
        x = self.head
        for i in range(self.level - 1, -1, -1):
            while x.forward[i] is not None and before(x.forward[i].key):
                x = x.forward[i]
                self.steps += 1
        x = x.forward[0]
        while x is not None:
            yield x.key
            x = x.forward[0]

    def __iter__(self) -> Iterator[Any]:
        x = self.head.forward[0]
        while x is not None:
            yield x.key
            x = x.forward[0]

    def __len__(self) -> int:
        return self.length

    # ---------- diagnostics ----------
    def render(self, limit: int = 24) -> str:
        """Level-by-level picture: the 'express lanes' get sparser going up."""
        keys = list(self)[:limit]
        lanes = []
        for lvl in range(self.level - 1, -1, -1):
            on = set()
            x = self.head.forward[lvl]
            while x is not None:
                on.add(x.key)
                x = x.forward[lvl]
            cells = [f"{str(k):>4}" if k in on else "   ." for k in keys]
            lanes.append(f"L{lvl:<2}|" + "".join(cells) + (" ..." if self.length > limit else ""))
        return "\n".join(lanes)

    def level_counts(self) -> list[int]:
        """How many nodes exist on each level (index 0 = level 0 = everything)."""
        out = []
        for lvl in range(self.level):
            n, x = 0, self.head.forward[lvl]
            while x is not None:
                n, x = n + 1, x.forward[lvl]
            out.append(n)
        return out

    def check_invariants(self) -> None:
        """Raise AssertionError if ordering, level links, or spans are inconsistent. For tests."""
        ranks: dict[int, int] = {id(self.head): 0}
        x, n = self.head.forward[0], 0
        prev = None
        while x is not None:
            n += 1
            ranks[id(x)] = n
            assert prev is None or prev < x.key, "level 0 not strictly increasing"
            prev, x = x.key, x.forward[0]
        assert n == self.length, f"length {self.length} != actual {n}"
        for lvl in range(self.level):
            node = self.head
            while True:
                nxt = node.forward[lvl]
                if nxt is None:
                    assert node.span[lvl] == self.length - ranks[id(node)], "tail span wrong"
                    break
                assert len(nxt.forward) > lvl, "node linked on a level above its height"
                assert node.span[lvl] == ranks[id(nxt)] - ranks[id(node)], f"span wrong on level {lvl}"
                node = nxt
        for lvl in range(self.level, self.max_level):
            assert self.head.forward[lvl] is None, "head has a link above self.level"
        assert self.level == 1 or self.head.forward[self.level - 1] is not None, "level not shrunk"


class ZSet:
    """Redis ZSET semantics: unique members, each with a float score, ordered by (score, member)."""

    def __init__(self, **skiplist_kwargs: Any) -> None:
        self._sl = SkipList(**skiplist_kwargs)
        self._score: dict[str, float] = {}

    @staticmethod
    def _check(member: Any, score: Any = 0.0) -> None:
        if not isinstance(member, str):
            raise TypeError("member must be a string")
        if isinstance(score, bool) or not isinstance(score, (int, float)) or math.isnan(score):
            raise ValueError("score must be a number (not NaN)")

    def add_score(self, member: str, score: float) -> bool:
        """Add or update. Returns True if the member is new (like ZADD's return value)."""
        self._check(member, score)
        old = self._score.get(member)
        if old is not None:
            if old == score:
                return False
            self._sl.delete((old, member))
        self._sl.insert((float(score), member))
        self._score[member] = float(score)
        return old is None

    def remove(self, member: str) -> bool:
        old = self._score.pop(member, None)
        if old is None:
            return False
        self._sl.delete((old, member))
        return True

    def score(self, member: str) -> float | None:
        return self._score.get(member)

    def get_rank(self, member: str) -> int | None:
        """0-based rank, lowest score first (ZRANK). O(log n) via spans."""
        s = self._score.get(member)
        return None if s is None else self._sl.rank((s, member))

    def range_by_rank(self, start: int, stop: int) -> list[tuple[str, float]]:
        """Members at ranks start..stop inclusive (ZRANGE ... WITHSCORES). Negative indices count from the end."""
        n = len(self)
        start, stop = (start + n if start < 0 else start), (stop + n if stop < 0 else stop)
        start, stop = max(start, 0), min(stop, n - 1)
        if start > stop or n == 0:
            return []
        out = []
        for key in self._sl.iter_from(lambda k, s=self._sl.kth(start): k < s):
            out.append((key[1], key[0]))
            if len(out) > stop - start:
                break
        return out

    def range_by_score(self, min_score: float, max_score: float) -> list[tuple[str, float]]:
        """All members with min_score <= score <= max_score, in order (ZRANGEBYSCORE). Seeks in O(log n)."""
        self._check("", min_score); self._check("", max_score)
        out = []
        for score, member in self._sl.iter_from(lambda k: k[0] < min_score):
            if score > max_score:
                break
            out.append((member, score))
        return out

    def __len__(self) -> int:
        return len(self._score)

    def __contains__(self, member: str) -> bool:
        return member in self._score
