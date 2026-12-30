"""NetLay: minimum-cost network layout via Prim's algorithm.

prim_heap   O((V+E) log V), best on sparse graphs.
prim_dense  O(V^2), no heap, best on dense graphs.
kruskal     union-find; used as an independent oracle in tests.
Edges are (u, v, cost) with integer node ids 0..n-1. Undirected.
"""
from __future__ import annotations

import heapq

Edge = tuple[int, int, float]


class Disconnected(Exception):
    """No spanning tree exists: the graph has more than one component."""


def _check(n: int, edges: list[Edge]) -> None:
    if n < 0:
        raise ValueError("n must be >= 0")
    for u, v, c in edges:
        if not (0 <= u < n and 0 <= v < n):
            raise ValueError(f"edge {(u, v, c)} references a node outside 0..{n - 1}")
        if c != c:
            raise ValueError("NaN cost")


def prim_heap(n: int, edges: list[Edge]) -> tuple[float, list[Edge]]:
    _check(n, edges)
    if n == 0:
        return 0.0, []
    adj: list[list[tuple[float, int, int]]] = [[] for _ in range(n)]
    for u, v, c in edges:
        if u != v:
            adj[u].append((c, v, u))
            adj[v].append((c, u, v))
    seen = [False] * n
    heap = [(0.0, 0, -1)]
    total, tree = 0.0, []
    while heap:
        c, v, parent = heapq.heappop(heap)
        if seen[v]:
            continue            # stale entry: v was reached more cheaply already
        seen[v] = True
        if parent >= 0:
            total += c
            tree.append((parent, v, c))
        for e in adj[v]:
            if not seen[e[1]]:
                heapq.heappush(heap, e)
    if not all(seen):
        raise Disconnected(f"{seen.count(False)} node(s) unreachable from node 0")
    return total, tree


def prim_dense(n: int, edges: list[Edge]) -> tuple[float, list[Edge]]:
    _check(n, edges)
    if n == 0:
        return 0.0, []
    INF = float("inf")
    w = [[INF] * n for _ in range(n)]
    for u, v, c in edges:
        if u != v and c < w[u][v]:
            w[u][v] = w[v][u] = c
    best, via, done = [INF] * n, [-1] * n, [False] * n
    best[0] = 0.0
    total, tree = 0.0, []
    for _ in range(n):
        v = min((i for i in range(n) if not done[i]), key=best.__getitem__)
        if best[v] == INF:
            raise Disconnected("graph is not connected")
        done[v] = True
        if via[v] >= 0:
            total += best[v]
            tree.append((via[v], v, best[v]))
        row = w[v]
        for u in range(n):
            if not done[u] and row[u] < best[u]:
                best[u], via[u] = row[u], v
    return total, tree


def kruskal(n: int, edges: list[Edge]) -> float:
    _check(n, edges)
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    total, used = 0.0, 0
    for u, v, c in sorted(edges, key=lambda e: e[2]):
        a, b = find(u), find(v)
        if a != b:
            parent[a] = b
            total += c
            used += 1
    if n and used != n - 1:
        raise Disconnected("graph is not connected")
    return total
