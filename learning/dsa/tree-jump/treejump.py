"""Binary lifting: k-th ancestor and LCA in O(log N) per query after O(N log N) preprocessing."""
from __future__ import annotations

from collections import deque


class BinaryLifting:
    def __init__(self, parent: list[int]) -> None:
        """`parent[v]` is v's parent; the root has parent -1. Exactly one root, no cycles."""
        n = len(parent)
        roots = [v for v in range(n) if parent[v] == -1]
        if n and len(roots) != 1:
            raise ValueError("tree must have exactly one root")
        for v, p in enumerate(parent):
            if p != -1 and not 0 <= p < n:
                raise ValueError(f"parent of {v} out of range")
        self.n = n
        self.root = roots[0] if n else -1
        children: list[list[int]] = [[] for _ in range(n)]
        for v, p in enumerate(parent):
            if p != -1:
                children[p].append(v)
        self.depth = [-1] * n
        if n:
            self.depth[self.root] = 0
            q = deque([self.root])
            while q:
                u = q.popleft()
                for c in children[u]:
                    self.depth[c] = self.depth[u] + 1
                    q.append(c)
            if any(d < 0 for d in self.depth):
                raise ValueError("parent array contains a cycle (some nodes unreachable from the root)")
        self.levels = max(1, (max(self.depth, default=0)).bit_length())
        # up[k][v] = the 2^k-th ancestor of v, or -1 if it does not exist
        self.up = [list(parent)]
        for k in range(1, self.levels):
            prev = self.up[k - 1]
            self.up.append([-1 if prev[v] == -1 else prev[prev[v]] for v in range(n)])

    def _check(self, v: int) -> None:
        if not 0 <= v < self.n:
            raise IndexError(f"node {v} out of range")

    def kth_ancestor(self, v: int, k: int) -> int:
        """The k-th ancestor of v, or -1 if k exceeds its depth."""
        self._check(v)
        if k < 0:
            raise ValueError("k must be >= 0")
        if k > self.depth[v]:
            return -1
        b = 0
        while k:
            if k & 1:
                v = self.up[b][v]
            k >>= 1
            b += 1
        return v

    def lca(self, u: int, v: int) -> int:
        self._check(u)
        self._check(v)
        if self.depth[u] < self.depth[v]:
            u, v = v, u
        u = self.kth_ancestor(u, self.depth[u] - self.depth[v])  # equalise depth
        if u == v:
            return u
        for k in range(self.levels - 1, -1, -1):  # jump while ancestors still differ
            if self.up[k][u] != self.up[k][v]:
                u, v = self.up[k][u], self.up[k][v]
        return self.up[0][u]

    def distance(self, u: int, v: int) -> int:
        return self.depth[u] + self.depth[v] - 2 * self.depth[self.lca(u, v)]

    def is_ancestor(self, a: int, v: int) -> bool:
        """True if a is an ancestor of v (or a == v)."""
        self._check(a)
        self._check(v)
        return self.depth[a] <= self.depth[v] and self.kth_ancestor(v, self.depth[v] - self.depth[a]) == a


def naive_kth(parent: list[int], v: int, k: int) -> int:
    for _ in range(k):
        if v == -1:
            return -1
        v = parent[v]
    return v


def naive_lca(parent: list[int], u: int, v: int) -> int:
    seen = set()
    while u != -1:
        seen.add(u)
        u = parent[u]
    while v not in seen:
        v = parent[v]
    return v
