"""IndexCraft: an in-memory B-Tree (the structure behind database indexes).

Minimum degree t (CLRS): every node except the root holds t-1 .. 2t-1 keys; an internal node with k keys has k+1 children;
all leaves are at the same depth. Insert uses PROACTIVE splitting: a full node is split on the way DOWN, so one pass suffices.
Unique keys; inserting an existing key replaces its value. Supports insert, get, range, in-order iteration, height, validate.
"""
from __future__ import annotations

import bisect
from typing import Any, Iterator, Optional


class _Node:
    __slots__ = ("keys", "vals", "kids")

    def __init__(self, leaf: bool) -> None:
        self.keys: list = []
        self.vals: list = []
        self.kids: Optional[list["_Node"]] = None if leaf else []

    @property
    def leaf(self) -> bool:
        return self.kids is None


class BTree:
    def __init__(self, t: int = 3) -> None:
        if t < 2:
            raise ValueError("minimum degree t must be >= 2")
        self.t = t
        self.root = _Node(leaf=True)
        self._size = 0
        self.splits = 0                                   # instrumentation: how many node splits happened

    def __len__(self) -> int:
        return self._size

    def __contains__(self, key: Any) -> bool:
        return self._find(key)[0]

    def get(self, key: Any, default: Any = None) -> Any:
        found, node, i = self._find(key)
        return node.vals[i] if found else default

    def _find(self, key: Any) -> tuple[bool, _Node, int]:
        n = self.root
        while True:
            i = bisect.bisect_left(n.keys, key)
            if i < len(n.keys) and n.keys[i] == key:
                return True, n, i
            if n.leaf:
                return False, n, i
            n = n.kids[i]                                  # type: ignore[index]

    def insert(self, key: Any, value: Any = None) -> None:
        found, node, i = self._find(key)
        if found:
            node.vals[i] = value                           # replace, no structural change
            return
        if len(self.root.keys) == 2 * self.t - 1:          # root full: the only way the tree grows taller
            new_root = _Node(leaf=False)
            new_root.kids.append(self.root)                # type: ignore[union-attr]
            self._split_child(new_root, 0)
            self.root = new_root
        self._insert_nonfull(self.root, key, value)
        self._size += 1

    def _split_child(self, parent: _Node, i: int) -> None:
        t = self.t
        full = parent.kids[i]                              # type: ignore[index]
        right = _Node(leaf=full.leaf)
        mid_k, mid_v = full.keys[t - 1], full.vals[t - 1]
        right.keys, right.vals = full.keys[t:], full.vals[t:]
        full.keys, full.vals = full.keys[:t - 1], full.vals[:t - 1]
        if not full.leaf:
            right.kids = full.kids[t:]                     # type: ignore[index]
            full.kids = full.kids[:t]                      # type: ignore[index]
        parent.keys.insert(i, mid_k)
        parent.vals.insert(i, mid_v)
        parent.kids.insert(i + 1, right)                   # type: ignore[union-attr]
        self.splits += 1

    def _insert_nonfull(self, n: _Node, key: Any, value: Any) -> None:
        while not n.leaf:
            i = bisect.bisect_left(n.keys, key)
            if len(n.kids[i].keys) == 2 * self.t - 1:      # type: ignore[index]
                self._split_child(n, i)
                if key > n.keys[i]:
                    i += 1
            n = n.kids[i]                                  # type: ignore[index]
        i = bisect.bisect_left(n.keys, key)
        n.keys.insert(i, key)
        n.vals.insert(i, value)

    def items(self) -> Iterator[tuple[Any, Any]]:
        def walk(n: _Node) -> Iterator[tuple[Any, Any]]:
            if n.leaf:
                yield from zip(n.keys, n.vals)
                return
            for i, k in enumerate(n.keys):
                yield from walk(n.kids[i])                 # type: ignore[index]
                yield k, n.vals[i]
            yield from walk(n.kids[-1])                    # type: ignore[index]
        return walk(self.root)

    def __iter__(self) -> Iterator[Any]:
        return (k for k, _ in self.items())

    def range(self, lo: Any, hi: Any) -> list[tuple[Any, Any]]:
        """Keys with lo <= key <= hi, ascending, visiting only subtrees that can contain them."""
        out: list[tuple[Any, Any]] = []

        def walk(n: _Node) -> None:
            i = bisect.bisect_left(n.keys, lo)
            while True:
                if not n.leaf:
                    walk(n.kids[i])                        # type: ignore[index]
                if i >= len(n.keys) or n.keys[i] > hi:
                    return
                out.append((n.keys[i], n.vals[i]))
                i += 1
        walk(self.root)
        return out

    def height(self) -> int:
        """Number of levels (empty / single-leaf tree = 1)."""
        h, n = 1, self.root
        while not n.leaf:
            n = n.kids[0]                                  # type: ignore[index]
            h += 1
        return h

    def node_count(self) -> int:
        def c(n: _Node) -> int:
            return 1 if n.leaf else 1 + sum(c(k) for k in n.kids)   # type: ignore[union-attr]
        return c(self.root)

    def validate(self) -> None:
        """Raise AssertionError if any B-Tree invariant is broken."""
        t = self.t
        depths: set[int] = set()

        def walk(n: _Node, depth: int, lo: Any, hi: Any, is_root: bool) -> int:
            assert len(n.keys) == len(n.vals)
            assert len(n.keys) <= 2 * t - 1, "node over-full"
            if not is_root:
                assert len(n.keys) >= t - 1, "node under-full"
            assert n.keys == sorted(n.keys) and len(set(n.keys)) == len(n.keys), "keys not strictly sorted"
            for k in n.keys:
                assert (lo is None or k > lo) and (hi is None or k < hi), "key outside its parent's range"
            if n.leaf:
                depths.add(depth)
                return len(n.keys)
            assert len(n.kids) == len(n.keys) + 1, "wrong child count"
            total = len(n.keys)
            bounds = [lo] + n.keys + [hi]
            for i, kid in enumerate(n.kids):
                total += walk(kid, depth + 1, bounds[i], bounds[i + 1], False)
            return total

        total = walk(self.root, 1, None, None, True)
        assert len(depths) <= 1, "leaves at different depths"
        assert total == self._size, "size mismatch"
