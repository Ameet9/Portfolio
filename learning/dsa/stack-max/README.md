# StackMax — unbounded knapsack (and rod cutting)

Pick any number of each instance type (cost, capacity) to maximise capacity within a budget. Four implementations: exponential recursion (taking an item **stays on the same index** — the whole difference from 0/1 knapsack), memoised, a 1-D table with the budget loop **ascending** (so an item can be reused), and a 0/1 version with the loop **descending**. `solve` also reconstructs the counts per type. `rod_cutting` is the same algorithm with a different story.

## Verified
`python -m pytest -q` — 136 tests incl. 80 random instances where all implementations agree with brute force, 40 where the 0/1 version matches exhaustive subset search, reconstruction checks, validation (zero cost would make the answer unbounded). `python bench.py` (14 types): budget 50 → brute force 157 ms, memo 0.3 ms, table 0.1 ms. Mutation check: 15 mutants, 13 caught; the 2 survivors are equivalent (`dp[b]=dp[b-1]` is implied because the best capacity is monotone in the budget; `>=` vs `>` only changes which tied choice is recorded).

## NOT verified
- With only a few item types the brute force is polynomial, not exponential, so the benchmark uses 14 types; timings are single runs.
- Integer costs only; no 'at most k of each' (bounded) variant.
