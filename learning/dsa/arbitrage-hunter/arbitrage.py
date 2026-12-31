"""Currency arbitrage = negative cycle in a graph with edge weight -log(rate). Bellman-Ford finds one."""
from __future__ import annotations

import math


def find_arbitrage(rates: dict[tuple[str, str], float]) -> list[str] | None:
    """Return a profitable cycle like ['USD','EUR','GBP','USD'] or None. Rates must be > 0."""
    for (a, b), r in rates.items():
        if not (r > 0 and math.isfinite(r)):
            raise ValueError(f"rate {a}->{b} must be positive and finite")
    nodes = sorted({c for pair in rates for c in pair})
    if not nodes:
        return None
    edges = [(a, b, -math.log(r)) for (a, b), r in rates.items()]
    dist = {n: 0.0 for n in nodes}  # virtual source to every node: finds cycles in every component
    pred: dict[str, str | None] = {n: None for n in nodes}
    changed = None
    for _ in range(len(nodes)):
        changed = None
        for a, b, w in edges:
            if dist[a] + w < dist[b] - 1e-12:  # epsilon so float noise on break-even loops is not "profit"
                dist[b] = dist[a] + w
                pred[b] = a
                changed = b
        if changed is None:
            return None
    # `changed` was relaxed in the n-th pass, so it is on or reachable from a negative cycle: walk back n steps to land inside it
    x = changed
    for _ in range(len(nodes)):
        x = pred[x]  # type: ignore[index]
    cycle = [x]
    y = pred[x]
    while y != x:
        cycle.append(y)  # type: ignore[arg-type]
        y = pred[y]  # type: ignore[index]
    cycle.append(x)
    cycle.reverse()
    return cycle


def cycle_profit(rates: dict[tuple[str, str], float], cycle: list[str]) -> float:
    """Multiplier from following `cycle` (first == last). >1 means profit."""
    if len(cycle) < 2 or cycle[0] != cycle[-1]:
        raise ValueError("cycle must start and end at the same currency")
    p = 1.0
    for a, b in zip(cycle, cycle[1:]):
        p *= rates[(a, b)]
    return p


def brute_force_has_arbitrage(rates: dict[tuple[str, str], float]) -> bool:
    """Oracle: try every simple cycle (exponential; only for tiny graphs)."""
    nodes = sorted({c for pair in rates for c in pair})

    def dfs(start: str, cur: str, prod: float, seen: frozenset[str]) -> bool:
        for (a, b), r in rates.items():
            if a != cur:
                continue
            if b == start and prod * r > 1 + 1e-9:
                return True
            if b not in seen and b > start and dfs(start, b, prod * r, seen | {b}):
                return True
        return False

    return any(dfs(n, n, 1.0, frozenset([n])) for n in nodes)
