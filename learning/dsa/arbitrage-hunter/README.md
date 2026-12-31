# ArbitrageHunter — currency arbitrage via Bellman-Ford

Arbitrage is a cycle whose rate product exceeds 1, i.e. a **negative cycle** under weight `-log(rate)`. Bellman-Ford starts every node at distance 0 (a virtual source, so cycles in any component are found); a relaxation in the n-th pass proves a negative cycle, and walking `pred` n times lands inside it so it can be extracted and verified with `cycle_profit`.

Rates must be positive and finite (otherwise `ValueError`). An epsilon of 1e-12 stops float noise on break-even loops from reading as profit.

## Verified
`python -m pytest -q` — 76 tests incl. 60 random graphs compared with an exhaustive simple-cycle oracle, consistent markets and markets with spreads (none expected), exact break-even loops, a separate component, an unreachable-from-first-node cycle, self-loops. A real bug was found by the tests (empty rate table crashed) and fixed. Mutation check: 13 mutants, 12 caught; the survivor (`r >= 0` vs `r > 0`) is equivalent because `math.log(0)` still raises `ValueError`.

## NOT verified
- Real quotes also have fees, bid/ask spreads and latency; this only finds *paper* arbitrage in a static table.
- The cycle found is one profitable cycle, not the most profitable. O(V·E); the epsilon is a heuristic tolerance.
