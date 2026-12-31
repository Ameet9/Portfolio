"""Unbounded knapsack: buy any number of each instance type to maximise capacity within a budget."""
from __future__ import annotations

from functools import lru_cache

Item = tuple[int, int]  # (cost, capacity)


def _validate(items: list[Item], budget: int) -> None:
    if budget < 0:
        raise ValueError("budget must be >= 0")
    for cost, cap in items:
        if cost <= 0:
            raise ValueError("costs must be > 0 (a free item would make the answer unbounded)")
        if cap < 0:
            raise ValueError("capacity must be >= 0")


def brute_force(items: list[Item], budget: int) -> int:
    """Exponential recursion. Taking an item stays on the SAME index (reusable); 0/1 knapsack would move to i+1."""
    _validate(items, budget)

    def go(i: int, left: int) -> int:
        if i == len(items):
            return 0
        cost, cap = items[i]
        best = go(i + 1, left)  # skip this type from now on
        if cost <= left:
            best = max(best, cap + go(i, left - cost))  # take one more, stay on i
        return best

    return go(0, budget)


def memoized(items: list[Item], budget: int) -> int:
    _validate(items, budget)

    @lru_cache(maxsize=None)
    def go(left: int) -> int:
        return max((cap + go(left - cost) for cost, cap in items if cost <= left), default=0)

    for b in range(budget + 1):  # warm the cache bottom-up so each call recurses only one level (no stack-depth limit)
        go(b)
    return go(budget)


def tabulated(items: list[Item], budget: int) -> int:
    return solve(items, budget)[0]


def solve(items: list[Item], budget: int) -> tuple[int, list[int]]:
    """Returns (best capacity, counts per item). dp[b] = best capacity using at most budget b.
    Budget is iterated ASCENDING so dp[b - cost] may already include this item (reuse). 0/1 needs DESCENDING."""
    _validate(items, budget)
    dp = [0] * (budget + 1)
    choice = [-1] * (budget + 1)  # item added last to reach dp[b]; -1 = money left unspent (same as dp[b-1])
    for b in range(1, budget + 1):
        dp[b] = dp[b - 1]
        for i, (cost, cap) in enumerate(items):
            if cost <= b and dp[b - cost] + cap > dp[b]:
                dp[b], choice[b] = dp[b - cost] + cap, i
    counts = [0] * len(items)
    b = budget
    while b > 0:
        if choice[b] == -1:
            b -= 1
        else:
            counts[choice[b]] += 1
            b -= items[choice[b]][0]
    return dp[budget], counts


def zero_one(items: list[Item], budget: int) -> int:
    """0/1 knapsack with a 1D array: budget iterated DESCENDING so each item is used at most once."""
    _validate(items, budget)
    dp = [0] * (budget + 1)
    for cost, cap in items:
        for b in range(budget, cost - 1, -1):
            dp[b] = max(dp[b], dp[b - cost] + cap)
    return dp[budget]


def rod_cutting(prices: list[int], n: int) -> int:
    """Rod of length n; prices[i] is the price of a piece of length i+1. Same algorithm, different story."""
    return tabulated([(i + 1, p) for i, p in enumerate(prices)], n)
