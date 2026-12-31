# MoQueries — Mo's algorithm for offline range-mode queries

Sort queries by (`l // B`, `r`) with `r` alternating direction per block, then slide one window `[cur_l, cur_r]` one step at a time with O(1) `add`/`remove`. Remove needs the maximum frequency to be able to **drop**, so the window keeps a frequency-of-frequencies table. `B = n / sqrt(q)` (≈ √n when q ≈ n). Returns (highest frequency, smallest value with it) per query in the original order plus the number of pointer moves.

## Verified
`python -m pytest -q` — 136 tests: 120 random arrays/queries against a brute-force oracle (also with the odd/even trick off and random block sizes), invalid queries, exact move counts on a traced example, and a 20 000 × 5 000 run where pointer moves are below a tenth of the naive scan steps and the odd/even trick reduces them. Mutation check: 19 mutants, 17 caught; the 2 survivors are equivalent (leaving a zero entry in `freq` and the empty-queries early return do not change any answer).

## NOT verified
- Offline only (all queries known up front); no updates between queries.
- `mode_value` scans the distinct values in the window once per query (O(distinct)), which can dominate for very large windows with many distinct values — the O((n+q)·√n) bound applies to the pointer movement.
- Timings were not benchmarked against a segment-tree approach.
