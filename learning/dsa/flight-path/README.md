# FlightPath — itinerary reconstruction (Hierholzer)

Tickets are directed edges; an itinerary using each once is an **Eulerian path**. Each airport keeps a min-heap of destinations. Hierholzer's DFS consumes the smallest unused edge and appends an airport on the way *back* (post-order), then reverses — dead ends land at the end of the route instead of truncating it. It is iterative (a 20 000-leg chain works) and `greedy_itinerary` is kept to show the naive approach failing (`JFK>KUL JFK>NRT NRT>JFK`). Invalid input raises `ValueError` after a degree check (start has out−in = 1 with one end in−out = 1, or all balanced) and a final length check (catches disconnected tickets).

## Verified
`python -m pytest -q` — 131 tests incl. 120 random ticket sets against an exhaustive backtracking oracle (valid walks and random sets, which are mostly unsolvable). Mutation check: 11 mutants, 8 caught; 3 survivors are equivalent (my post-order mutant was textually different but identical in effect, the degree check's pair test which the length check backstops, and the empty-ticket early return).

## NOT verified
- Airport codes are compared as plain strings (no validation); the start is `JFK` by default.
- Worst case O(E log E); the brute-force oracle is exponential and only used on ≤9 tickets.
