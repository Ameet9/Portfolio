"""Reconstruct an itinerary that uses every ticket once, starting at JFK, lexicographically smallest.
Hierholzer's algorithm on a directed multigraph: an Eulerian path."""
from __future__ import annotations

import heapq
from collections import defaultdict


def check_euler_path(tickets: list[tuple[str, str]], start: str) -> bool:
    """Degree condition for a directed Eulerian path from `start` (does not check connectivity)."""
    out: dict[str, int] = defaultdict(int)
    inn: dict[str, int] = defaultdict(int)
    for a, b in tickets:
        out[a] += 1
        inn[b] += 1
    starts = ends = 0
    for n in set(out) | set(inn):
        d = out[n] - inn[n]
        if d == 1:
            starts += 1
            if n != start:
                return False
        elif d == -1:
            ends += 1
        elif d != 0:
            return False
    return (starts, ends) in ((0, 0), (1, 1))


def reconstruct_itinerary(tickets: list[tuple[str, str]], start: str = "JFK") -> list[str]:
    """Raises ValueError if no itinerary uses every ticket exactly once."""
    if not tickets:
        return [start]
    graph: dict[str, list[str]] = defaultdict(list)
    for a, b in tickets:
        heapq.heappush(graph[a], b)
    if not check_euler_path(tickets, start):
        raise ValueError("no itinerary uses every ticket exactly once")
    route: list[str] = []
    stack = [start]  # iterative: deep itineraries must not hit the recursion limit
    while stack:
        while graph[stack[-1]]:
            stack.append(heapq.heappop(graph[stack[-1]]))  # consume the smallest unused edge
        route.append(stack.pop())  # dead end: record on the way back (post-order)
    route.reverse()
    if len(route) != len(tickets) + 1:
        raise ValueError("tickets are not all reachable from the start")
    return route


def greedy_itinerary(tickets: list[tuple[str, str]], start: str = "JFK") -> list[str]:
    """The naive approach that fails: always take the smallest next destination, never backtrack."""
    graph: dict[str, list[str]] = defaultdict(list)
    for a, b in tickets:
        heapq.heappush(graph[a], b)
    route = [start]
    while graph[route[-1]]:
        route.append(heapq.heappop(graph[route[-1]]))
    return route


def brute_force_itinerary(tickets: list[tuple[str, str]], start: str = "JFK") -> list[str] | None:
    """Oracle: lexicographically smallest valid route by exhaustive backtracking."""
    ts = sorted(tickets)
    used = [False] * len(ts)
    best: list[list[str]] = []

    def go(cur: str, path: list[str]) -> bool:
        if len(path) == len(ts) + 1:
            best.append(list(path))
            return True
        for i, (a, b) in enumerate(ts):
            if not used[i] and a == cur:
                used[i] = True
                path.append(b)
                if go(b, path):
                    return True
                path.pop()
                used[i] = False
        return False

    go(start, [start])
    return best[0] if best else None
