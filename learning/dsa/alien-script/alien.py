"""Alien dictionary: derive the letter order from a sorted word list (topological sort, Kahn's algorithm)."""
from __future__ import annotations

from collections import deque


class InvalidOrder(ValueError):
    pass


def build_graph(words: list[str]) -> tuple[dict[str, set[str]], dict[str, int]]:
    letters = {c for w in words for c in w}  # every letter, even ones with no constraints
    adj: dict[str, set[str]] = {c: set() for c in letters}
    indeg = {c: 0 for c in letters}
    for a, b in zip(words, words[1:]):  # adjacent pairs only: sortedness is transitive
        for x, y in zip(a, b):
            if x != y:  # only the FIRST difference carries information
                if y not in adj[x]:  # the same constraint can be derived many times; count it once
                    adj[x].add(y)
                    indeg[y] += 1
                break
        else:
            if len(a) > len(b):  # "abc" before "ab" is impossible under any alphabet
                raise InvalidOrder(f"{a!r} cannot precede its own prefix {b!r}")
    return adj, indeg


def alien_order(words: list[str]) -> str:
    """One valid alphabet (ties broken alphabetically for determinism). Raises InvalidOrder if none exists."""
    adj, indeg = build_graph(words)
    queue = deque(sorted(c for c, d in indeg.items() if d == 0))
    out: list[str] = []
    while queue:
        c = queue.popleft()
        out.append(c)
        for n in sorted(adj[c]):
            indeg[n] -= 1
            if indeg[n] == 0:
                queue.append(n)
    if len(out) != len(indeg):  # some letters never reached in-degree 0: a cycle
        raise InvalidOrder("contradictory ordering (cycle)")
    return "".join(out)


def is_sorted_under(words: list[str], alphabet: str) -> bool:
    rank = {c: i for i, c in enumerate(alphabet)}
    keys = [[rank[c] for c in w] for w in words]
    return all(a <= b for a, b in zip(keys, keys[1:]))
