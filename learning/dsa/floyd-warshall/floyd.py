"""Floyd-Warshall all-pairs shortest paths for a service mesh (latencies in ms).

Recurrence: let D_k[i][j] be the shortest i->j path that may only use nodes 0..k-1 as INTERMEDIATE hops.
    D_0[i][j] = direct edge weight (0 on the diagonal, INF if no edge)
    D_k+1[i][j] = min( D_k[i][j],  D_k[i][k] + D_k[k][j] )
`k` must be the OUTER loop: pass k assumes every shorter-waypoint answer is already final.
"""
from __future__ import annotations

import heapq
import math
from dataclasses import dataclass, field
from typing import Optional, Sequence

INF = math.inf
Edge = tuple[int, int, float]


class NegativeCycleError(Exception):
    """The requested path is undefined: a negative cycle is reachable on the way (latency -> -infinity)."""


@dataclass
class Result:
    n: int
    dist: list[list[float]]
    nxt: list[list[Optional[int]]]                 # nxt[i][j] = first hop after i on a shortest i->j path
    has_negative_cycle: bool = False
    on_cycle: set[int] = field(default_factory=set)             # nodes that lie on a negative cycle
    undefined: set[tuple[int, int]] = field(default_factory=set)  # pairs whose distance is -infinity

    def path(self, u: int, v: int) -> Optional[list[int]]:
        """Hop list u..v, None if v is unreachable, NegativeCycleError if the distance is -infinity."""
        self._check(u), self._check(v)
        if (u, v) in self.undefined:
            raise NegativeCycleError(f"no shortest path {u}->{v}: a negative cycle is reachable")
        if self.nxt[u][v] is None and u != v:
            return None
        out = [u]
        while u != v:
            u = self.nxt[u][v]  # type: ignore[assignment]
            out.append(u)
        return out

    def _check(self, i: int) -> None:
        if not 0 <= i < self.n:
            raise IndexError(f"node {i} out of range 0..{self.n - 1}")


def build_matrix(n: int, edges: Sequence[Edge]) -> tuple[list[list[float]], list[list[Optional[int]]]]:
    if n < 0:
        raise ValueError("n must be >= 0")
    dist = [[INF] * n for _ in range(n)]
    nxt: list[list[Optional[int]]] = [[None] * n for _ in range(n)]
    for i in range(n):
        dist[i][i] = 0.0
        nxt[i][i] = i
    for u, v, w in edges:
        if not (0 <= u < n and 0 <= v < n):
            raise ValueError(f"edge ({u},{v}) has a node outside 0..{n - 1}")
        if isinstance(w, bool) or not isinstance(w, (int, float)) or math.isnan(w) or w == INF or w == -INF:
            raise ValueError(f"edge ({u},{v}) has an invalid weight {w!r}")
        if w < dist[u][v]:                          # parallel links: keep the cheapest; negative self-loop wins on diagonal
            dist[u][v] = float(w)
            nxt[u][v] = v
    return dist, nxt


def floyd_warshall(n: int, edges: Sequence[Edge]) -> Result:
    dist, nxt = build_matrix(n, edges)
    for k in range(n):                              # k = "may we also route through service k?"  (OUTERMOST)
        dk = dist[k]
        for i in range(n):
            dik = dist[i][k]
            if dik == INF:
                continue
            di, ni = dist[i], nxt[i]
            for j in range(n):
                alt = dik + dk[j]
                if alt < di[j]:
                    di[j] = alt
                    ni[j] = ni[k]                   # first hop towards j is the first hop towards k
    on_cycle = {i for i in range(n) if dist[i][i] < 0}
    res = Result(n, dist, nxt, bool(on_cycle), on_cycle)
    if on_cycle:                                    # every pair that can route through a negative cycle is -inf
        for i in range(n):
            for j in range(n):
                if any(dist[i][c] < INF and dist[c][j] < INF for c in on_cycle):
                    res.undefined.add((i, j))
    return res


def dijkstra_all_pairs(n: int, edges: Sequence[Edge]) -> list[list[float]]:
    """Dijkstra from every source: O(V * E log V). Only valid for non-negative weights."""
    adj: list[list[tuple[int, float]]] = [[] for _ in range(n)]
    for u, v, w in edges:
        if w < 0:
            raise ValueError("Dijkstra cannot handle negative weights")
        adj[u].append((v, w))
    out = []
    for s in range(n):
        d = [INF] * n
        d[s] = 0.0
        pq = [(0.0, s)]
        while pq:
            du, u = heapq.heappop(pq)
            if du > d[u]:
                continue
            for v, w in adj[u]:
                if du + w < d[v]:
                    d[v] = du + w
                    heapq.heappush(pq, (d[v], v))
        out.append(d)
    return out


def bellman_ford(n: int, edges: Sequence[Edge], src: int) -> Optional[list[float]]:
    """Oracle for tests. Returns None if a negative cycle is reachable from src."""
    d = [INF] * n
    d[src] = 0.0
    for _ in range(n - 1):
        changed = False
        for u, v, w in edges:
            if d[u] + w < d[v]:
                d[v] = d[u] + w
                changed = True
        if not changed:
            break
    if any(d[u] + w < d[v] for u, v, w in edges):
        return None
    return d
