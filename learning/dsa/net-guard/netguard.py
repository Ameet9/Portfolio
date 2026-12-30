"""NetGuard: bridges (critical connections) and articulation points with Tarjan's low-link DFS.

disc[v] = DFS discovery time. low[v] = earliest discovery time reachable from v's subtree using tree
edges down and at most ONE back edge up. Edge (u, child) is a bridge iff low[child] > disc[u].

Two details that matter:
- the DFS skips the *edge it arrived by* (by edge id), not "the parent vertex". Skipping the parent
  vertex would wrongly treat two parallel links between the same servers as a single bridge.
- the DFS is iterative, so a 100,000-server chain does not hit Python's recursion limit.
"""
from __future__ import annotations

from collections import defaultdict, deque
from typing import Hashable, Iterable

Node = Hashable
Edge = tuple[Node, Node]


def _adjacency(edges: Iterable[Edge]) -> tuple[dict[Node, list[tuple[Node, int]]], list[Edge]]:
    adj: dict[Node, list[tuple[Node, int]]] = defaultdict(list)
    kept: list[Edge] = []
    for u, v in edges:
        adj[u]; adj[v]                       # make isolated endpoints exist
        if u == v:
            continue                         # a self-loop never connects anything, ignore it
        eid = len(kept)
        kept.append((u, v))
        adj[u].append((v, eid))
        adj[v].append((u, eid))
    return adj, kept


def analyze(edges: Iterable[Edge], nodes: Iterable[Node] = ()) -> tuple[list[Edge], set[Node]]:
    """Return (bridges, articulation_points) in one DFS pass per component: O(V + E)."""
    adj, kept = _adjacency(edges)
    for n in nodes:
        adj[n]
    disc: dict[Node, int] = {}
    low: dict[Node, int] = {}
    bridges: list[Edge] = []
    cut: set[Node] = set()
    timer = 0

    for root in list(adj):
        if root in disc:
            continue
        disc[root] = low[root] = timer; timer += 1
        root_children = 0
        # frame: (vertex, edge id we arrived by, iterator over its neighbours)
        stack = [(root, -1, iter(adj[root]))]
        while stack:
            u, in_edge, it = stack[-1]
            advanced = False
            for v, eid in it:
                if eid == in_edge:
                    continue                                 # do not walk straight back along the same link
                if v not in disc:                            # tree edge: go deeper
                    disc[v] = low[v] = timer; timer += 1
                    if u == root:
                        root_children += 1
                    stack.append((v, eid, iter(adj[v])))
                    advanced = True
                    break
                low[u] = min(low[u], disc[v])                # back edge: the "back door"
            if advanced:
                continue
            stack.pop()                                      # u is finished
            if stack:
                p = stack[-1][0]
                low[p] = min(low[p], low[u])                 # parent inherits the best escape route
                if low[u] > disc[p]:
                    bridges.append(kept[in_edge])            # nothing in u's subtree reaches p or above
                if p != root and low[u] >= disc[p]:
                    cut.add(p)                               # ">=": reaching p itself is not enough
        if root_children >= 2:
            cut.add(root)                                    # root is special: needs two DFS subtrees
    return bridges, cut


def find_bridges(edges: Iterable[Edge], nodes: Iterable[Node] = ()) -> list[Edge]:
    return analyze(edges, nodes)[0]


def find_articulation_points(edges: Iterable[Edge], nodes: Iterable[Node] = ()) -> set[Node]:
    return analyze(edges, nodes)[1]


# ---------- brute-force oracles (O(E * (V+E))), used by the tests and the benchmark ----------
def _components(adj_edges: list[Edge], nodes: set[Node]) -> int:
    adj: dict[Node, list[Node]] = {n: [] for n in nodes}
    for u, v in adj_edges:
        adj[u].append(v); adj[v].append(u)
    seen: set[Node] = set()
    count = 0
    for s in nodes:
        if s in seen:
            continue
        count += 1
        seen.add(s)
        q = deque([s])
        while q:
            x = q.popleft()
            for y in adj[x]:
                if y not in seen:
                    seen.add(y); q.append(y)
    return count


def brute_bridges(edges: Iterable[Edge], nodes: Iterable[Node] = ()) -> list[Edge]:
    edges = [e for e in edges if e[0] != e[1]]
    allnodes = {n for e in edges for n in e} | set(nodes)
    base = _components(edges, allnodes)
    return [e for i, e in enumerate(edges) if _components(edges[:i] + edges[i + 1:], allnodes) > base]


def brute_articulation_points(edges: Iterable[Edge], nodes: Iterable[Node] = ()) -> set[Node]:
    edges = [e for e in edges if e[0] != e[1]]
    allnodes = {n for e in edges for n in e} | set(nodes)
    base = _components(edges, allnodes)
    out = set()
    for x in allnodes:
        rest = allnodes - {x}
        kept = [e for e in edges if x not in e]
        if _components(kept, rest) > base:      # an isolated x lowers the count, a leaf keeps it, a cut vertex raises it
            out.add(x)
    return out


def norm(edges: Iterable[Edge]) -> set[frozenset]:
    """Order-insensitive edge set for comparing results (parallel links are not bridges, so no dups)."""
    return {frozenset(e) for e in edges}
