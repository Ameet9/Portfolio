"""ChangeMaster: Coin Change, the full DP progression.

min coins:  brute force (exponential) -> memoised top-down -> bottom-up table (+ reconstruction)
ways:       combinations (coins outer loop)  vs  permutations (amount outer loop) -- loop order is the whole difference
"""
from __future__ import annotations

import argparse
import sys
import time
from functools import lru_cache

MAX_AMOUNT = 10_000_000
INF = float("inf")


def _validate(amount: int, coins: list[int]) -> list[int]:
    if not isinstance(amount, int) or isinstance(amount, bool) or amount < 0 or amount > MAX_AMOUNT:
        raise ValueError(f"amount must be an integer in 0..{MAX_AMOUNT}")
    if not coins:
        raise ValueError("need at least one coin")
    for c in coins:
        if not isinstance(c, int) or isinstance(c, bool) or c <= 0:
            raise ValueError("coins must be positive integers")      # a 0 or negative coin makes the recursion/table loop forever
    return sorted(set(coins))


def min_coins_brute(amount: int, coins: list[int]) -> int:
    """Exponential. -1 if impossible. Only sensible for small amounts."""
    coins = _validate(amount, coins)

    def go(rem: int) -> float:
        if rem == 0:
            return 0
        best = INF
        for c in coins:
            if c <= rem:
                best = min(best, 1 + go(rem - c))
        return best
    r = go(amount)
    return -1 if r == INF else int(r)


def min_coins_memo(amount: int, coins: list[int]) -> int:
    coins = _validate(amount, coins)
    if amount > 900:
        raise ValueError("top-down recursion depth: use the table for amount > 900")   # honest guard, not a hidden RecursionError

    @lru_cache(maxsize=None)
    def go(rem: int) -> float:
        if rem == 0:
            return 0
        best = INF
        for c in coins:
            if c <= rem:
                best = min(best, 1 + go(rem - c))
        return best
    r = go(amount)
    return -1 if r == INF else int(r)


def min_coins(amount: int, coins: list[int]) -> tuple[int, list[int]]:
    """Bottom-up table with solution reconstruction. Returns (count, coins used); (-1, []) if impossible."""
    coins = _validate(amount, coins)
    dp = [INF] * (amount + 1)
    choice = [0] * (amount + 1)                       # which coin produced dp[a]
    dp[0] = 0
    for a in range(1, amount + 1):
        for c in coins:
            if c > a:
                break                                  # coins are sorted
            if dp[a - c] + 1 < dp[a]:
                dp[a] = dp[a - c] + 1
                choice[a] = c
    if dp[amount] == INF:
        return -1, []
    used, a = [], amount
    while a > 0:
        used.append(choice[a])
        a -= choice[a]
    return int(dp[amount]), sorted(used, reverse=True)


def ways(amount: int, coins: list[int]) -> int:
    """Number of COMBINATIONS (order does not matter). Coins in the OUTER loop: each coin is 'decided' once."""
    coins = _validate(amount, coins)
    dp = [0] * (amount + 1)
    dp[0] = 1
    for c in coins:
        for a in range(c, amount + 1):
            dp[a] += dp[a - c]
    return dp[amount]


def permutations_count(amount: int, coins: list[int]) -> int:
    """Number of ORDERED sequences. Amount in the OUTER loop: every coin may come last at each amount, so 1+2 and 2+1 differ."""
    coins = _validate(amount, coins)
    dp = [0] * (amount + 1)
    dp[0] = 1
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:
                dp[a] += dp[a - c]
    return dp[amount]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Coin change: minimum coins and number of ways.")
    ap.add_argument("--amount", type=int, required=True)
    ap.add_argument("--coins", required=True, help="comma-separated, e.g. 1,5,10,25")
    ap.add_argument("--compare", action="store_true", help="time brute force vs memo vs table (brute force only if amount <= 40)")
    a = ap.parse_args(argv)
    try:
        coins = [int(x) for x in a.coins.split(",") if x.strip()]
        n, used = min_coins(a.amount, coins)
        if n < 0:
            print(f"amount {a.amount} cannot be made from {sorted(set(coins))}")
        else:
            print(f"minimum coins: {n}  ->  {' + '.join(map(str, used)) or '(nothing)'}")
        print(f"distinct ways (combinations): {ways(a.amount, coins)}")
        if a.compare:
            for name, f, limit in (("brute force", lambda: min_coins_brute(a.amount, coins), 40), ("memoised", lambda: min_coins_memo(a.amount, coins), 900), ("table", lambda: min_coins(a.amount, coins), MAX_AMOUNT)):
                if a.amount > limit:
                    print(f"  {name:<12} skipped (amount > {limit})"); continue
                t = time.perf_counter(); f(); print(f"  {name:<12} {(time.perf_counter() - t) * 1000:10.3f} ms")
        return 0 if n >= 0 else 1
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
