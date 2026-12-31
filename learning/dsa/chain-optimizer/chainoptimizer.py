"""ChainOptimizer: matrix chain multiplication (interval DP).

dims has n+1 entries; matrix i (0-based) is dims[i] x dims[i+1]. Multiplying p x q by q x r costs p*q*r scalar multiplications.
  min_cost_brute   try every split, no caching                       O(Catalan-ish) ~ exponential
  min_cost_memo    same recursion, memo keyed by (i, j)              O(n^3)
  solve_table      bottom-up by INCREASING CHAIN LENGTH + split table O(n^3) time, O(n^2) space
  parenthesize     rebuild "((A(BC))D)" from the split table
"""
from __future__ import annotations

import string
import sys
from typing import Sequence


def _check(dims: Sequence[int]) -> int:
    if len(dims) < 2:
        raise ValueError("need at least one matrix (two dimensions)")
    if any((not isinstance(d, int)) or isinstance(d, bool) or d <= 0 for d in dims):
        raise ValueError("dimensions must be positive integers")
    return len(dims) - 1


def min_cost_brute(dims: Sequence[int]) -> int:
    n = _check(dims)

    def go(i: int, j: int) -> int:                    # matrices i..j inclusive
        if i == j:
            return 0
        return min(go(i, k) + go(k + 1, j) + dims[i] * dims[k + 1] * dims[j + 1] for k in range(i, j))
    return go(0, n - 1)


def min_cost_memo(dims: Sequence[int]) -> int:
    n = _check(dims)
    memo: dict[tuple[int, int], int] = {}

    def go(i: int, j: int) -> int:
        if i == j:
            return 0
        if (i, j) not in memo:
            memo[(i, j)] = min(go(i, k) + go(k + 1, j) + dims[i] * dims[k + 1] * dims[j + 1] for k in range(i, j))
        return memo[(i, j)]
    old = sys.getrecursionlimit()
    sys.setrecursionlimit(max(old, 4 * n + 100))     # depth is at most n
    try:
        return go(0, n - 1)
    finally:
        sys.setrecursionlimit(old)


def solve_table(dims: Sequence[int]) -> tuple[list[list[int]], list[list[int]]]:
    """Returns (cost, split): cost[i][j] = min multiplications for matrices i..j; split[i][j] = the k that achieved it."""
    n = _check(dims)
    cost = [[0] * n for _ in range(n)]
    split = [[-1] * n for _ in range(n)]
    for length in range(2, n + 1):                    # shorter intervals first: cost[i][k] and cost[k+1][j] are strictly shorter
        for i in range(0, n - length + 1):
            j = i + length - 1
            best = None
            for k in range(i, j):
                c = cost[i][k] + cost[k + 1][j] + dims[i] * dims[k + 1] * dims[j + 1]
                if best is None or c < best:
                    best, split[i][j] = c, k
            cost[i][j] = best  # type: ignore[assignment]
    return cost, split


def min_cost(dims: Sequence[int]) -> int:
    n = _check(dims)
    return solve_table(dims)[0][0][n - 1]


def _names(n: int) -> list[str]:
    letters = string.ascii_uppercase
    return [letters[i] if i < 26 else f"<{i}>" for i in range(n)]       # "<26>" cannot be confused with the letters


def parenthesize(dims: Sequence[int], names: Sequence[str] | None = None) -> str:
    n = _check(dims)
    _, split = solve_table(dims)
    nm = list(names) if names is not None else _names(n)
    if len(nm) != n:
        raise ValueError("need one name per matrix")

    def build(i: int, j: int) -> str:
        if i == j:
            return nm[i]
        k = split[i][j]
        return f"({build(i, k)}{build(k + 1, j)})"
    return build(0, n - 1)


def cost_of(dims: Sequence[int], expr: str, names: Sequence[str] | None = None) -> int:
    """Independent evaluator: parse a fully parenthesised product like '((AB)C)' and add up p*q*r. Used as a test oracle."""
    n = _check(dims)
    nm = list(names) if names is not None else _names(n)
    pos = 0

    def parse() -> tuple[int, int, int]:             # (rows, cols, cost)
        nonlocal pos
        if expr[pos] == "(":
            pos += 1
            a = parse(); b = parse()
            assert expr[pos] == ")"; pos += 1
            if a[1] != b[0]:
                raise ValueError("incompatible shapes")
            return a[0], b[1], a[2] + b[2] + a[0] * a[1] * b[1]
        for idx, name in enumerate(nm):
            if expr.startswith(name, pos):
                pos += len(name)
                return dims[idx], dims[idx + 1], 0
        raise ValueError(f"unknown token at {pos}")
    r, c, total = parse()
    if pos != len(expr):
        raise ValueError("trailing characters")
    return total


def naive_left_to_right_cost(dims: Sequence[int]) -> int:
    n = _check(dims)
    return sum(dims[0] * dims[k] * dims[k + 1] for k in range(1, n))
