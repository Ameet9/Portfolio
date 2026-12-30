# OverlapHawk

Interval tree: a treap (balanced BST) ordered by `(start, end)`, where every node stores the **max end in its subtree**. That one extra number lets a search skip whole subtrees.

- `any_overlap(lo, hi)`: one overlapping interval in O(log n) (the CLRS descent: go left only if `left.max_hi >= lo`, else right).
- `all_overlaps(lo, hi)`: every overlap, sorted, output-sensitive O(log n + k) (prune by `max_hi < lo` on the left and by `start > hi` on the right).
- `insert`, `remove` (one copy; duplicates are allowed), `find_conflicts(meetings)` (calendar use), `merge_intervals`.
- Intervals are **closed**: `[1,3]` and `[3,5]` overlap.
- Balance: random priorities with split/merge, so no rotation code. Expected height O(log n).

```
python -m pytest -q     # 57 tests
python bench.py
```

## Verified
- 57 tests pass: closed-endpoint edge cases, duplicates, remove-missing, negative values, 40 seeded random op sequences (insert/remove/query) checked against a brute-force oracle plus structural invariants (sizes, `max_hi`, BST order, heap order), sorted-input balance (5,000 sorted inserts → height < 60), 20,000-node tree, and a pruning test that counts visited nodes.
- 10 mutants were caught (`>` vs `>=` in the descent, open right endpoint, `max_hi` not maintained, size not maintained, wrong remove split, remove dropping duplicates, no start pruning, no priorities, touching intervals not merging, no `max_hi` pruning). The last one produced **correct answers but O(n) work**, so it survived until I added the `visited` counter and a test on it. Correctness tests alone do not catch lost pruning.
- One of my own test oracles was wrong at first (a set collapsed duplicate pairs); fixed to compare sorted lists.

## Benchmark (this machine, pure Python, intervals of length ≤200 in 0..10M, 200 queries)
| n | brute any | tree any | brute all | tree all |
|---|---|---|---|---|
| 1,000 | 76 µs | 3.3 µs | 55 µs | 5.2 µs |
| 10,000 | 716 µs | 7.6 µs | 649 µs | 11.5 µs |
| 100,000 | 3,251 µs | 5.8 µs | 6,178 µs | 18.8 µs |

Building 100k intervals took 5.6 s (about 56 µs per insert; split/merge is not cheap in Python). If you only need one batch of queries over static data, sorting once and bisecting is simpler. Timings vary run to run.

## Not verified / notes
- Expected (not worst-case) balance: it is randomised. The tests use fixed seeds.
- Integers only (no floats/datetimes tested); no thread safety.
