import time
from changemaker import min_coins_brute, min_coins_memo, min_coins_table, Counter, count_combinations, count_permutations
c = Counter(); min_coins_brute([1, 2, 5], 12, c); print("brute force on amount 12 with [1,2,5]: calls", c.calls, "; minCoins(5) computed", c.per_amount[5], "times")
print(f"{'amount':>7} {'brute':>10} {'memo':>9} {'table':>9}")
for amt in (15, 20, 25, 30, 35, 1000, 10000):
    row = []
    for f in (min_coins_brute, min_coins_memo, lambda co, a: min_coins_table(co, a)[0]):
        if f is min_coins_brute and amt > 35: row.append(None); continue
        t = time.perf_counter(); f([1, 2, 5], amt); row.append(time.perf_counter() - t)
    print(f"{amt:>7} " + " ".join(f"{x:>10.4f}" if x is not None else f"{'-':>10}" for x in row))
print("amount 4, coins [1,2,3]: combinations", count_combinations([1,2,3],4), "ordered", count_permutations([1,2,3],4))
