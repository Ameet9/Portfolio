# RouteMax — exact shortest tour with Held-Karp

`dp[mask][j]` = cheapest path that starts at `start`, visits exactly the cities in `mask`, and ends at `j`.
Transition adds one unvisited city; parent pointers rebuild the order. **O(n²·2ⁿ)** time, **O(n·2ⁿ)** memory, versus **O(n!)** brute force.

Handles asymmetric and one-way costs (`inf` = no road), open paths (`round_trip=False`), any start city, unreachable inputs (returns `inf`), and
rejects NaN/negative/non-square input and `n > 22` (the table would not fit in memory).

## Measured (`python bench.py`, random points in the unit square, pure Python)
| n | Held-Karp | brute force | greedy nearest-neighbour is worse by |
|---|---|---|---|
| 8 | 0.001 s | 0.015 s | 5.3 % |
| 10 | 0.006 s | 1.03 s | 15.0 % |
| 12 | 0.031 s | – | 3.7 % |
| 14 | 0.17 s | – | 4.3 % |
| 16 | 0.77 s | – | 10.4 % |
Time roughly doubles-plus per added city, as expected. (Single random instance per row; the heuristic gap varies a lot by instance.)

## Verification
- 72 tests pass: 60 random instances vs the brute-force oracle (symmetric, asymmetric, open and closed, random start), path really costs the reported total and visits every city once, unreachable, one-way, ties/floats, validation.
- Mutation checks caught: dropping the return leg (45 fail), wrong parent pointer (53), reversed edge direction in the transition (27) or at the start (32). Changing `<` to `<=` on ties survives, correctly: it changes which equal-cost tour is returned, not the cost.
- Limits: exact only to ~20 cities; for larger inputs use heuristics (nearest-neighbour + 2-opt, Christofides, OR-Tools).
