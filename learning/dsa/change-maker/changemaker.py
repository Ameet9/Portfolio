"""ChangeMaker: Coin Change, two different questions on the same input.

 (a) min_coins_*  : fewest coins that sum to `amount` (optimisation DP)            -> None if impossible
 (b) count_combinations : number of DISTINCT multisets of coins summing to amount     (loop COINS outside, amounts inside)
     count_permutations : number of ORDERED sequences (what you get with the loops swapped - the classic wrong answer)
Coins may repeat in the input (deduplicated); coins must be positive ints; amount must be a non-negative int.
"""
from __future__ import annotations

import sys
from dataclasses import dataclass
from typing import Optional, Sequence


def _check(coins: Sequence[int], amount: int) -> list[int]:
    if isinstance(amount, bool) or not isinstance(amount, int) or amount < 0:
        raise ValueError("amount must be a non-negative integer")
    if any(isinstance(c, bool) or not isinstance(c, int) or c <= 0 for c in coins):
        raise ValueError("coins must be positive integers")
    return sorted(set(coins))


@dataclass
class Counter:
    calls: int = 0
    per_amount: dict[int, int] = None  # type: ignore[assignment]

    def __post_init__(self) -> None:
        self.per_amount = {}


def min_coins_brute(coins: Sequence[int], amount: int, counter: Optional[Counter] = None) -> Optional[int]:
    cs = _check(coins, amount)

    def go(a: int) -> float:
        if counter is not None:
            counter.calls += 1
            counter.per_amount[a] = counter.per_amount.get(a, 0) + 1
        if a == 0:
            return 0
        best = float("inf")
        for c in cs:
            if c <= a:
                best = min(best, 1 + go(a - c))
        return best
    r = go(amount)
    return None if r == float("inf") else int(r)


def min_coins_memo(coins: Sequence[int], amount: int) -> Optional[int]:
    cs = _check(coins, amount)
    memo: dict[int, float] = {}

    def go(a: int) -> float:                           # keyed by amount ALONE: the answer depends on nothing else
        if a == 0:
            return 0
        if a in memo:
            return memo[a]
        best = float("inf")
        for c in cs:
            if c <= a:
                best = min(best, 1 + go(a - c))
        memo[a] = best
        return best
    old = sys.getrecursionlimit()
    sys.setrecursionlimit(max(old, amount + 200))
    try:
        r = go(amount)
    finally:
        sys.setrecursionlimit(old)
    return None if r == float("inf") else int(r)


def min_coins_table(coins: Sequence[int], amount: int) -> tuple[Optional[int], Optional[list[int]]]:
    """Bottom-up. Returns (count, coins used) or (None, None). `parent[a]` remembers the coin that was last added to reach a."""
    cs = _check(coins, amount)
    INF = amount + 1                                    # any real answer is <= amount (all 1s), so amount+1 is a safe "unreachable"
    dp = [0] + [INF] * amount
    parent = [0] * (amount + 1)
    for a in range(1, amount + 1):
        for c in cs:
            if c > a:
                break                                    # coins are sorted
            if dp[a - c] + 1 < dp[a]:
                dp[a], parent[a] = dp[a - c] + 1, c
    if dp[amount] >= INF:
        return None, None
    used, a = [], amount
    while a > 0:
        used.append(parent[a]); a -= parent[a]
    return dp[amount], sorted(used, reverse=True)


def count_combinations(coins: Sequence[int], amount: int) -> int:
    cs = _check(coins, amount)
    ways = [1] + [0] * amount
    for c in cs:                                         # COINS outside: each coin is "decided" once, so {1,2} and {2,1} are the same combination
        for a in range(c, amount + 1):
            ways[a] += ways[a - c]
    return ways[amount]


def count_permutations(coins: Sequence[int], amount: int) -> int:
    cs = _check(coins, amount)
    ways = [1] + [0] * amount
    for a in range(1, amount + 1):                       # AMOUNTS outside: every coin may be the last one at every step -> order matters
        for c in cs:
            if c <= a:
                ways[a] += ways[a - c]
    return ways[amount]


def main(argv: Optional[list[str]] = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) < 2:
        print("usage: python changemaker.py AMOUNT COIN [COIN ...]", file=sys.stderr)
        return 2
    try:
        amount, coins = int(args[0]), [int(x) for x in args[1:]]
        n, used = min_coins_table(coins, amount)
        print(f"fewest coins: {n}" + (f"  = {' + '.join(map(str, used))}" if used else ""))
        print(f"combinations: {count_combinations(coins, amount)}   (ordered sequences: {count_permutations(coins, amount)})")
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
