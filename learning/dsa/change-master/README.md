# ChangeMaster — Coin Change, brute force → memo → table, plus counting ways

```
python changemaster.py --amount 93 --coins 1,5,10,25 [--compare]
minimum coins: 8  ->  25 + 25 + 25 + 10 + 5 + 1 + 1 + 1
distinct ways (combinations): 187
```

## The progression
1. **Brute force** `min_coins_brute`: try every coin, recurse on the remainder, `+1`, take the minimum. Exponential — same sub-amounts are recomputed along many paths.
2. **Memoised** `min_coins_memo`: cache by remaining amount → O(amount × coins). It refuses `amount > 900` with a clear message instead of failing with `RecursionError`.
3. **Table** `min_coins`: `dp[0]=0`, `dp[a] = 1 + min(dp[a-c])`; O(amount × coins) time, O(amount) space, no recursion. A parallel `choice[]` array lets it **reconstruct the actual coins**. Impossible amounts stay `inf` → reported as `-1`.
4. **Number of ways** `ways`: *coins in the outer loop* counts **combinations** (each coin type is decided once, order irrelevant). `permutations_count` puts the *amount in the outer loop*, so any coin can come last at each amount and `1+2` ≠ `2+1`. `ways(4,[1,2]) == 3` (1111, 112, 22) but `permutations_count(4,[1,2]) == 5`.

Greedy fails: `min_coins(6, [1,3,4])` is `3+3` (2 coins); largest-first gives `4+1+1` (3).

## Measured (`--compare`, amount 36 with 1,5,10,25; one run, this machine)
brute force 44 ms · memoised 0.17 ms · table 0.04 ms. A test confirms the exponential growth (amount 28 takes > 10× as long as 20 with coins 1,2,5), and the table solves amount 100,000 with 4 coins instantly.

## Verification
- 246 tests pass: 150 random cases where the table, memo and brute force all agree with an **independent BFS oracle** and the reconstruction is a real solution; 80 random cases where `ways` equals explicit enumeration of combinations; permutations checked against `itertools.product`; impossible/zero/duplicate-coin cases; validation (0/negative/float/bool coins would make loops run forever or misbehave); CLI.
- Mutation checks, all caught: swapped loop orders (both directions), `dp[0]` off by one, wrong reconstruction, greedy-only choice, validation removed, memo taking the first path instead of the minimum.
- One of my own test lines had a wrong hand-computed expectation (7 instead of 8 coins for 93); the code was right.
- Not done: the bounded variant (each coin used at most once), arbitrary-precision `ways` timing for huge amounts (Python ints handle it, I did not benchmark it).
