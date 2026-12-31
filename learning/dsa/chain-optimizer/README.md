# ChainOptimizer — matrix chain multiplication (interval DP)

`dims` has n+1 numbers; matrix i is `dims[i] × dims[i+1]`; `p×q · q×r` costs `p·q·r`.

* `min_cost_brute` (try every split), `min_cost_memo` (memo keyed by `(i, j)`), `solve_table` (bottom-up by **increasing chain length**, plus a `split[i][j]` table), `parenthesize` (rebuild `((A(BC))D)` from the splits), `cost_of` (independent evaluator for a parenthesised expression — used as the oracle, so tests don't trust the DP's own table).
* Recurrence: `cost[i][j] = min over k∈[i,j-1] of cost[i][k] + cost[k+1][j] + dims[i]·dims[k+1]·dims[j+1]`.

Worked example from the plan: `10×30, 30×5, 5×60` → `((AB)C)` = **4 500** (the other order is 27 000). Note the plan's "10 500" for the other order is off: `30·5·60 + 10·30·60 = 9 000 + 18 000 = 27 000`.
CLRS instance `[30,35,15,5,10,20,25]` → 15 125, `((A(BC))((DE)F))`.

## Measured (`python bench.py`, random dims 5–100, seconds)
| n | brute | memo | table |
|---|---|---|---|
| 10 | 0.012 | 0.0003 | 0.0001 |
| 15 | 2.5 | 0.0006 | 0.0002 |
| 17 | 21.8 | 0.0009 | 0.0003 |
| 20 | skipped (would take tens of minutes at the ~×3 per matrix growth seen here) | 0.0014 | 0.0004 |
| 200 | – | 1.67 | 0.38 |

## Things I tested that the plan only asserts
* **Why fill by chain length:** a naive row-by-row fill gives a wrong answer on the CLRS instance (`test_iteration_order_matters…`).
* **"Knuth's optimisation gives ~O(n² log n)" — it does not apply to matrix-chain.** Restricting `k` to `[opt[i][j-1], opt[i+1][j]]` returns wrong costs (counterexample `[14, 2, 9, 17, 16, 13, 10]`; in a throwaway run of 20 000 random chains with 3–7 matrices about 44% of results were wrong or undefined). Knuth's speed-up needs the quadrangle inequality, which MCM lacks. The known sub-cubic algorithm is Hu–Shing (O(n log n)), which I did not implement.
* Naming: for more than 26 matrices names become `<26>`, `<27>`… (my first scheme `M26` collided with the letter `M` in the parser — caught by a failing test).

## Verification
94 pytest tests: 40 random chains (≤ 8 matrices) against an exhaustive enumeration of **all** parenthesizations, 40 random chains up to 40 matrices where the returned expression is re-costed by the independent evaluator, textbook cases, invalid input, big chain with deep memo recursion. 15 hand-made mutants: 14 caught; the survivor (`<` → `<=` on ties) changes *which* optimal split is chosen, not the cost, so it is an equivalent mutant. Not verified: chains beyond ~300 matrices in the memo version (recursion depth is raised temporarily), non-integer dimensions (rejected).
