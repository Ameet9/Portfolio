"""Max network flow via Edmonds-Karp (BFS augmenting paths on a residual graph).

    python flowmax.py network.txt SOURCE SINK

File format, one link per line:  `from to capacity`   (blank lines and # comments ignored)
"""
from __future__ import annotations

import argparse
import sys
from collections import defaultdict, deque
from dataclasses import dataclass, field

Graph = dict[str, dict[str, int]]


@dataclass
class FlowResult:
    max_flow: int
    flow: dict[tuple[str, str], int] = field(default_factory=dict)  # net flow on original edges
    saturated: list[tuple[str, str]] = field(default_factory=list)  # edges at full capacity
    min_cut: list[tuple[str, str]] = field(default_factory=list)  # saturated edges crossing the cut
    augmentations: int = 0


def build_graph(edges: list[tuple[str, str, int]]) -> Graph:
    """graph[u][v] = capacity. Parallel edges are merged by summing capacity."""
    graph: Graph = defaultdict(lambda: defaultdict(int))
    for u, v, cap in edges:
        if cap < 0:
            raise ValueError(f"negative capacity on {u}->{v}")
        graph[u][v] += cap
        graph[v]  # make sure sink-only nodes exist
    return graph


def _bfs_path(residual: Graph, source: str, sink: str) -> dict[str, str] | None:
    """Shortest augmenting path (fewest edges) using only residual capacity > 0.

    BFS is what makes this Edmonds-Karp rather than plain Ford-Fulkerson: shortest paths bound
    the number of augmentations by O(VE), independent of the capacity values.
    """
    parent = {source: source}
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v, cap in residual[u].items():
            if cap > 0 and v not in parent:
                parent[v] = u
                if v == sink:
                    return parent
                queue.append(v)
    return None


def edmonds_karp(edges: list[tuple[str, str, int]], source: str, sink: str) -> FlowResult:
    if source == sink:
        raise ValueError("source and sink must differ")
    original = build_graph(edges)
    for node in (source, sink):
        if node not in original:
            raise ValueError(f"unknown node {node!r}")
    residual: Graph = defaultdict(lambda: defaultdict(int))
    for u in original:
        for v, cap in original[u].items():
            residual[u][v] += cap
            residual[v][u] += 0  # reverse edge: lets later paths UNDO earlier routing

    total = augmentations = 0
    while (parent := _bfs_path(residual, source, sink)) is not None:
        path, v = [], sink
        while v != source:
            path.append((parent[v], v))
            v = parent[v]
        bottleneck = min(residual[u][v] for u, v in path)  # weakest link
        for u, v in path:
            residual[u][v] -= bottleneck
            residual[v][u] += bottleneck
        total += bottleneck
        augmentations += 1

    flow, saturated = {}, []
    for u in original:
        for v, cap in original[u].items():
            used = cap - residual[u][v]
            if used > 0:
                flow[(u, v)] = used
            if cap > 0 and residual[u][v] == 0:
                saturated.append((u, v))

    # min cut = edges from nodes still reachable from source to nodes that are not
    reachable = {source}
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v, cap in residual[u].items():
            if cap > 0 and v not in reachable:
                reachable.add(v)
                queue.append(v)
    cut = sorted((u, v) for u in original for v, cap in original[u].items()
                 if u in reachable and v not in reachable and cap > 0)
    return FlowResult(total, flow, sorted(saturated), cut, augmentations)


def parse_network(text: str) -> list[tuple[str, str, int]]:
    edges = []
    for lineno, raw in enumerate(text.splitlines(), 1):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) != 3 or not parts[2].isdigit():
            raise ValueError(f"line {lineno}: expected 'from to capacity' (non-negative integer), got {raw!r}")
        edges.append((parts[0], parts[1], int(parts[2])))
    return edges


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file")
    ap.add_argument("source")
    ap.add_argument("sink")
    args = ap.parse_args(argv)
    try:
        with open(args.file, encoding="utf-8") as fh:
            result = edmonds_karp(parse_network(fh.read()), args.source, args.sink)
    except (OSError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    print(f"max flow {args.source} -> {args.sink}: {result.max_flow}  ({result.augmentations} augmenting paths)")
    print("saturated links (the bottlenecks):", ", ".join(f"{u}->{v}" for u, v in result.saturated) or "none")
    print("min cut:", ", ".join(f"{u}->{v}" for u, v in result.min_cut) or "none")
    return 0


if __name__ == "__main__":
    sys.exit(main())
