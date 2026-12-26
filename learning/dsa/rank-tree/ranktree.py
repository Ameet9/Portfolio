"""RankTree: an AVL tree (self-balancing BST) used as a live leaderboard.

Keys are ``(-score, name)`` so an in-order walk is highest score first, ties broken by name.
Every node stores ``height`` (for balancing) and ``size`` (subtree node count), which makes
``rank`` and ``select`` O(log n) instead of an O(n) in-order walk.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterator, Optional

Key = tuple[int, str]


@dataclass
class Node:
    key: Key
    left: Optional["Node"] = None
    right: Optional["Node"] = None
    height: int = 1
    size: int = 1


def height(n: Optional[Node]) -> int:
    return n.height if n else 0


def size(n: Optional[Node]) -> int:
    return n.size if n else 0


def update(n: Node) -> None:
    n.height = 1 + max(height(n.left), height(n.right))
    n.size = 1 + size(n.left) + size(n.right)


def balance_factor(n: Optional[Node]) -> int:
    return height(n.left) - height(n.right) if n else 0


def rotate_right(y: Node) -> Node:
    """      y            x
            / \\          / \\
           x   C   ->   A   y        B (x's old right child) moves under y
          / \\              / \\
         A   B            B   C
    """
    x = y.left
    assert x is not None
    y.left, x.right = x.right, y
    update(y)
    update(x)
    return x


def rotate_left(x: Node) -> Node:
    y = x.right
    assert y is not None
    x.right, y.left = y.left, x
    update(x)
    update(y)
    return y


def rebalance(n: Node) -> Node:
    update(n)
    bf = balance_factor(n)
    if bf > 1:                                   # left-heavy
        if balance_factor(n.left) < 0:           # LR: first turn the left child into LL
            n.left = rotate_left(n.left)  # type: ignore[arg-type]
        return rotate_right(n)                   # LL
    if bf < -1:                                  # right-heavy
        if balance_factor(n.right) > 0:          # RL
            n.right = rotate_right(n.right)  # type: ignore[arg-type]
        return rotate_left(n)                    # RR
    return n


class AVLTree:
    """A set of comparable keys. ``balanced=False`` gives the plain BST of step 1, for comparison."""

    def __init__(self, *, balanced: bool = True) -> None:
        self.root: Optional[Node] = None
        self.balanced = balanced

    def __len__(self) -> int:
        return size(self.root)

    def height(self) -> int:
        return height(self.root)

    def insert(self, key: Key) -> bool:
        """Insert; return False if the key was already present (no change)."""
        before = len(self)
        self.root = self._insert(self.root, key)
        return len(self) != before

    def _insert(self, n: Optional[Node], key: Key) -> Node:
        if n is None:
            return Node(key)
        if key < n.key:
            n.left = self._insert(n.left, key)
        elif key > n.key:
            n.right = self._insert(n.right, key)
        else:
            return n
        return rebalance(n) if self.balanced else self._plain_update(n)

    @staticmethod
    def _plain_update(n: Node) -> Node:
        update(n)
        return n

    def remove(self, key: Key) -> bool:
        before = len(self)
        self.root = self._remove(self.root, key)
        return len(self) != before

    def _remove(self, n: Optional[Node], key: Key) -> Optional[Node]:
        if n is None:
            return None
        if key < n.key:
            n.left = self._remove(n.left, key)
        elif key > n.key:
            n.right = self._remove(n.right, key)
        else:
            if n.left is None:
                return n.right
            if n.right is None:
                return n.left
            succ = n.right
            while succ.left:
                succ = succ.left
            n.key = succ.key
            n.right = self._remove(n.right, succ.key)
        return rebalance(n) if self.balanced else self._plain_update(n)

    def __contains__(self, key: Key) -> bool:
        n = self.root
        while n:
            if key == n.key:
                return True
            n = n.left if key < n.key else n.right
        return False

    def inorder(self) -> Iterator[Key]:
        """Iterative, so a degenerate 100k-deep plain BST cannot blow the recursion limit."""
        stack: list[Node] = []
        n = self.root
        while stack or n:
            while n:
                stack.append(n)
                n = n.left
            n = stack.pop()
            yield n.key
            n = n.right

    def rank_of(self, key: Key) -> int | None:
        """0-based position of key in sorted order, or None. O(log n) via subtree sizes."""
        n, r = self.root, 0
        while n:
            if key < n.key:
                n = n.left
            elif key > n.key:
                r += size(n.left) + 1
                n = n.right
            else:
                return r + size(n.left)
        return None

    def select(self, index: int) -> Key:
        """The key at 0-based position index. O(log n)."""
        if not 0 <= index < len(self):
            raise IndexError(index)
        n = self.root
        while n:
            ls = size(n.left)
            if index < ls:
                n = n.left
            elif index == ls:
                return n.key
            else:
                index -= ls + 1
                n = n.right
        raise AssertionError("unreachable")

    def check_invariants(self) -> None:
        """Raise AssertionError if ordering, heights, sizes or (when balanced) AVL balance are wrong."""
        def walk(n: Optional[Node], lo: Optional[Key], hi: Optional[Key]) -> tuple[int, int]:
            if n is None:
                return 0, 0
            assert (lo is None or n.key > lo) and (hi is None or n.key < hi), "BST order violated"
            lh, ls = walk(n.left, lo, n.key)
            rh, rs = walk(n.right, n.key, hi)
            assert n.height == 1 + max(lh, rh), "stale height"
            assert n.size == 1 + ls + rs, "stale size"
            if self.balanced:
                assert abs(lh - rh) <= 1, "AVL balance violated"
            return n.height, n.size
        walk(self.root, None, None)


class Leaderboard:
    """Highest score first. A player has one score; updating moves them."""

    MAX_NAME = 64

    def __init__(self) -> None:
        self._tree = AVLTree()
        self._score: dict[str, int] = {}

    def __len__(self) -> int:
        return len(self._score)

    def submit(self, name: str, score: int) -> None:
        if not isinstance(name, str) or not name or len(name) > self.MAX_NAME:
            raise ValueError(f"name must be 1..{self.MAX_NAME} characters")
        if isinstance(score, bool) or not isinstance(score, int):
            raise ValueError("score must be an int")
        if name in self._score:
            self._tree.remove((-self._score[name], name))
        self._score[name] = score
        self._tree.insert((-score, name))

    def remove(self, name: str) -> bool:
        if name not in self._score:
            return False
        self._tree.remove((-self._score.pop(name), name))
        return True

    def rank(self, name: str) -> int | None:
        """1-based rank (1 = top), or None for an unknown player. O(log n)."""
        if name not in self._score:
            return None
        r = self._tree.rank_of((-self._score[name], name))
        return None if r is None else r + 1

    def top(self, k: int) -> list[tuple[str, int]]:
        out = []
        for i, (neg, name) in enumerate(self._tree.inorder()):
            if i >= k:
                break
            out.append((name, -neg))
        return out

    def at_rank(self, rank: int) -> tuple[str, int]:
        neg, name = self._tree.select(rank - 1)
        return name, -neg

    def height(self) -> int:
        return self._tree.height()
