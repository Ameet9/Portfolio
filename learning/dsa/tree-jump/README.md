# TreeJump — binary lifting for k-th ancestor and LCA

`up[k][v]` is the 2^k-th ancestor of v, built from `up[k-1]` in O(N log N). `kth_ancestor` walks the set bits of k; `lca` first equalises depths, then jumps both nodes by decreasing powers of two while their ancestors differ. Also `distance` and `is_ancestor`. The constructor validates a single root, parent range, and unreachable-from-root nodes (cycles).

## Verified
`python -m pytest -q` — 73 tests: hand-checked small tree, exhaustive all-pairs LCA, 60 random trees (bushy and chain-like) against naive walks, invalid parent arrays, a 100 000-node chain where 2 000 LCA queries are faster per query than the naive walk. Mutation check: 18 mutants, 17 caught; the survivor (not guarding `-1` in the table) is equivalent given the depth-equalisation step, but it relies on Python's negative indexing so the guard stays in the code.

## NOT verified
- Static trees only (no re-parenting); the table costs O(N log N) memory.
- No Euler-tour/RMQ O(1)-query variant; the speed test compares against the naive walk only.
