"""Bipartite check (2-colourability) three ways: BFS, DFS, and Union-Find with 'opposite' shadow nodes."""
from __future__ import annotations

from collections import deque
from collections.abc import Hashable, Iterable

Edge = tuple[Hashable, Hashable]
Adj = dict[Hashable, list[Hashable]]


def adjacency(nodes: Iterable[Hashable], edges: Iterable[Edge]) -> Adj:
    adj: Adj = {n: [] for n in nodes}
    for u, v in edges:
        if u not in adj or v not in adj:
            raise ValueError(f"edge ({u!r}, {v!r}) uses an unknown node")
        adj[u].append(v)
        adj[v].append(u)
    return adj


def two_color_bfs(adj: Adj) -> dict[Hashable, int] | None:
    color: dict[Hashable, int] = {}
    for start in adj:  # every component, not just the first
        if start in color:
            continue
        color[start] = 0
        q = deque([start])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if v not in color:
                    color[v] = 1 - color[u]
                    q.append(v)
                elif color[v] == color[u]:  # also catches self-loops (u is its own neighbour)
                    return None
    return color


def two_color_dfs(adj: Adj) -> dict[Hashable, int] | None:
    color: dict[Hashable, int] = {}
    for start in adj:
        if start in color:
            continue
        color[start] = 0
        stack = [start]  # iterative: a long path must not hit the recursion limit
        while stack:
            u = stack.pop()
            for v in adj[u]:
                if v not in color:
                    color[v] = 1 - color[u]
                    stack.append(v)
                elif color[v] == color[u]:
                    return None
    return color


class DSU:
    def __init__(self) -> None:
        self.p: dict[Hashable, Hashable] = {}

    def find(self, x: Hashable) -> Hashable:
        self.p.setdefault(x, x)
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]
            x = self.p[x]
        return x

    def union(self, a: Hashable, b: Hashable) -> None:
        self.p[self.find(a)] = self.find(b)


def is_bipartite_dsu(nodes: Iterable[Hashable], edges: Iterable[Edge]) -> bool:
    """u and v must differ: union(u, opp(v)) and union(v, opp(u)); contradiction once a node shares a set with its own opp."""
    known = set(nodes)
    dsu = DSU()
    for u, v in edges:
        if u not in known or v not in known:
            raise ValueError(f"edge ({u!r}, {v!r}) uses an unknown node")
        dsu.union(u, ("opp", v))
        dsu.union(v, ("opp", u))
        if dsu.find(u) == dsu.find(("opp", u)) or dsu.find(v) == dsu.find(("opp", v)):
            return False
    return True


def is_valid_coloring(adj: Adj, color: dict[Hashable, int]) -> bool:
    return set(color) == set(adj) and all(color[u] != color[v] for u in adj for v in adj[u])
