# ChangeMaker — Coin Change, two questions on one input

* **Minimum coins** (optimisation): brute force → memo (keyed by amount alone) → bottom-up table with a `parent[]` array to print *which* coins (`11` with `{1,2,5}` → `5 + 5 + 1`). Unreachable → `None`.
* **Number of ways** (counting): `count_combinations` loops **coins outside, amounts inside**; `count_permutations` swaps the loops and counts ordered sequences. The trap made concrete: amount 4, coins `{1,2,3}` → **4** combinations vs **7** ordered sequences; amount 11, coins `{1,2,5}` → 11 vs 218.
* Greedy is wrong (`{1,3,4}` for 6: greedy `4+1+1` = 3 coins, optimum `3+3` = 2) — tested.

## Measured (`python bench.py`, coins `{1,2,5}`)
Brute force on amount 12 makes **899 calls** and recomputes `minCoins(5)` **26 times**.

| amount | brute | memo | table |
|---|---|---|---|
| 15 | 0.002 s | 0.0001 | 0.00003 |
| 25 | 0.37 s | 0.0001 | 0.00003 |
| 30 | 4.6 s | 0.0001 | 0.00004 |
| 35 | **64 s** | 0.0001 | 0.00004 |
| 10 000 | – | 0.017 s | 0.005 s |

Brute force grows ~×13 per +5 in the amount; memo/table are O(amount × coins).

## Verification
103 pytest tests: examples, greedy counter-example, unreachable/empty-coin cases, duplicate and unsorted coins, reconstruction checked against a BFS oracle (sum, membership, optimal length), 40 random instances × 3 min-variants vs the BFS oracle, 40 random counting instances vs two independent exhaustive counters, known totals (293 / 242 ways to make a dollar, Fibonacci for ordered `{1,2}`), recursion depth for memo at 5 000, 99 999 with real coin denominations, input validation (bool/float/negative/zero), CLI. 16 hand-made mutants: 15 caught (one by hang detection: removing the memo lookup makes the 5 000-amount test never finish); 1 equivalent survivor (`break` vs `continue` on the sorted coin list changes speed only).
Not verified: very large coin sets, amounts beyond ~10⁶ (table memory), floating-point money (rejected by design — use integer cents).
