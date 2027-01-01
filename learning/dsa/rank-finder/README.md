# RankFinder — Treap as an order-statistics multiset

A treap (BST on keys + max-heap on random priorities) whose nodes also store subtree `size`, so `select(k)` (k-th smallest, 0-indexed), `rank(x)` (how many elements are `<= x`), `count_less(x)`, `percentile(p)` and `median()` are O(log n) expected, alongside `insert` and `delete`. Duplicates share one node with a `count` (size counts elements, not nodes). Delete rotates the doomed node down toward its higher-priority child until it has at most one child, which keeps the heap property without the in-order-successor trick. `check_invariants()` verifies BST order, heap order, counts and sizes. The RNG is seedable for deterministic tests.

## Verified
`python -m pytest -q` — 57 tests: empty/single/duplicate cases, exact select/rank on a known set, bounds errors, nearest-rank percentiles (rounded up), 40 random insert/delete/query sequences checked against a `bisect`-maintained sorted list (with invariants checked along the way), deleting everything in random order, sorted/reverse/constant insertions keeping height ≤ 6·log2 n (20 000 sorted keys), strings and tuples as keys, and that the invariant checker really detects corrupted sizes, priorities and key order.
Mutation check: 35 mutants, 33 caught. Survivors are equivalent: `>=` instead of `>` in the rotate-up test only differs when two random floats tie, and the empty-treap guard in `percentile` is redundant because `select(-1)` raises the same `IndexError`.

`python bench.py` (matchmaking workload: build, then per round a join, a leave, a rank query, the median and the p90; results cross-checked to be identical between the two structures):
| players | rounds | Treap build / ops | sorted list (`insort`) build / ops |
|---|---|---|---|
| 5 000 | 5 000 | 0.04 s / 0.15 s | 0.00 s / 0.04 s |
| 100 000 | 20 000 | 1.42 s / 0.98 s | 1.17 s / 0.95 s |
| 1 000 000 | 20 000 | 17.8 s / 1.0 s | 226.9 s / 33.8 s |

So at small sizes the plain sorted list **wins** (its O(n) insert is a fast C memmove); they are about even near 100 000; at 1 000 000 the treap's per-operation cost is about 34× lower. Single runs on one machine.

## NOT verified
- O(log n) is *expected*, not worst-case; I checked height empirically (sorted input), not adversarially.
- Not thread-safe; a coarse lock would be the simple fix, fine-grained locking across rotations is not attempted.
- Recursive insert/delete: depth is O(log n) in expectation, so no recursion-limit problem was seen up to 1 000 000 keys, but a pathological priority sequence is not ruled out.
- The benchmark measures CPython on one machine; the Treap is pure Python, so constants are large.
