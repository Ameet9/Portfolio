"""Treap as an order-statistics multiset: BST on keys, max-heap on random priorities, subtree sizes.

insert / delete / select(k) / rank(x) are O(log n) expected. Duplicate keys share one node with a count, so
`size` counts elements (not nodes). select is 0-indexed (select(0) is the minimum).
"""
from __future__ import annotations

import random
from typing import Any, Iterator, Optional


class Node:
    __slots__ = ("key", "prio", "left", "right", "count", "size")

    def __init__(self, key: Any, prio: float) -> None:
        self.key, self.prio = key, prio
        self.left: Optional[Node] = None
        self.right: Optional[Node] = None
        self.count = 1
        self.size = 1


def _size(n: Optional[Node]) -> int:
    return n.size if n else 0


def _fix(n: Node) -> None:
    n.size = n.count + _size(n.left) + _size(n.right)


def _rotate_right(n: Node) -> Node:
    l = n.left
    n.left, l.right = l.right, n
    _fix(n)
    _fix(l)
    return l


def _rotate_left(n: Node) -> Node:
    r = n.right
    n.right, r.left = r.left, n
    _fix(n)
    _fix(r)
    return r


class Treap:
    def __init__(self, seed: int | None = None) -> None:
        self._rng = random.Random(seed)
        self.root: Optional[Node] = None

    def __len__(self) -> int:
        return _size(self.root)

    def __contains__(self, key: Any) -> bool:
        return self.count(key) > 0

    def count(self, key: Any) -> int:
        n = self.root
        while n:
            if key == n.key:
                return n.count
            n = n.left if key < n.key else n.right
        return 0

    # -- updates ------------------------------------------------------------------------------------------
    def insert(self, key: Any) -> None:
        self.root = self._insert(self.root, key)

    def _insert(self, n: Optional[Node], key: Any) -> Node:
        if n is None:
            return Node(key, self._rng.random())
        if key == n.key:
            n.count += 1
        elif key < n.key:
            n.left = self._insert(n.left, key)
            if n.left.prio > n.prio:
                n = _rotate_right(n)
        else:
            n.right = self._insert(n.right, key)
            if n.right.prio > n.prio:
                n = _rotate_left(n)
        _fix(n)
        return n

    def delete(self, key: Any) -> bool:
        """Remove ONE occurrence of key. Returns whether anything was removed."""
        if key not in self:
            return False
        self.root = self._delete(self.root, key)
        return True

    def _delete(self, n: Node, key: Any) -> Optional[Node]:
        if key < n.key:
            n.left = self._delete(n.left, key)
        elif key > n.key:
            n.right = self._delete(n.right, key)
        elif n.count > 1:
            n.count -= 1
        else:
            return self._remove_node(n)
        _fix(n)
        return n

    def _remove_node(self, n: Node) -> Optional[Node]:
        # rotate the doomed node down toward the higher-priority child until it has <= 1 child
        if n.left is None:
            return n.right
        if n.right is None:
            return n.left
        if n.left.prio > n.right.prio:
            top = _rotate_right(n)
            top.right = self._remove_node(top.right)
        else:
            top = _rotate_left(n)
            top.left = self._remove_node(top.left)
        _fix(top)
        return top

    # -- order statistics ---------------------------------------------------------------------------------
    def select(self, k: int) -> Any:
        """k-th smallest element, 0-indexed."""
        if not 0 <= k < len(self):
            raise IndexError("k out of range")
        n = self.root
        while True:
            ls = _size(n.left)
            if k < ls:
                n = n.left
            elif k < ls + n.count:
                return n.key
            else:
                k -= ls + n.count
                n = n.right

    def rank(self, x: Any) -> int:
        """How many elements are <= x."""
        total, n = 0, self.root
        while n:
            if x < n.key:
                n = n.left
            else:
                total += _size(n.left) + n.count
                n = n.right
        return total

    def count_less(self, x: Any) -> int:
        total, n = 0, self.root
        while n:
            if x <= n.key:
                n = n.left
            else:
                total += _size(n.left) + n.count
                n = n.right
        return total

    def percentile(self, p: float) -> Any:
        """Nearest-rank percentile, 0 < p <= 100."""
        if not 0 < p <= 100:
            raise ValueError("p must be in (0, 100]")
        if not self:
            raise IndexError("empty treap")
        import math
        return self.select(math.ceil(p / 100 * len(self)) - 1)

    def median(self) -> Any:
        return self.percentile(50)

    # -- introspection ------------------------------------------------------------------------------------
    def __bool__(self) -> bool:
        return self.root is not None

    def __iter__(self) -> Iterator[Any]:
        stack, n = [], self.root
        while stack or n:
            while n:
                stack.append(n)
                n = n.left
            n = stack.pop()
            for _ in range(n.count):
                yield n.key
            n = n.right

    def height(self) -> int:
        best, stack = 0, [(self.root, 1)] if self.root else []
        while stack:
            n, d = stack.pop()
            best = max(best, d)
            for c in (n.left, n.right):
                if c:
                    stack.append((c, d + 1))
        return best

    def check_invariants(self) -> None:
        """Raise AssertionError if BST order, heap order, counts or sizes are wrong."""
        def walk(n, lo, hi):
            if n is None:
                return 0
            assert n.count >= 1, "count"
            assert (lo is None or n.key > lo) and (hi is None or n.key < hi), "bst order"
            for c in (n.left, n.right):
                assert c is None or c.prio <= n.prio, "heap order"
            s = n.count + walk(n.left, lo, n.key) + walk(n.right, n.key, hi)
            assert n.size == s, "size"
            return s
        walk(self.root, None, None)
