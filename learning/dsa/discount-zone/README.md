# DiscountZone

Segment tree with **lazy propagation**: `range_add(l, r, delta)` ("discount items l..r") and `range_sum(l, r)` ("total value of l..r"), both O(log n). Indices are 0-based, inclusive.

How the laziness works: when an update covers a node's whole segment, only that node's `sum` is bumped and the delta is parked in `lazy[node]`; it is pushed to the two children only when a later operation has to descend through the node. Forgetting to push (or to clear the tag) is the classic bug, and the mutation checks below target exactly that.

```
python -m pytest -q   # 73 tests
python bench.py
```

## Verified
- 73 tests: hand-checked cases (overlapping updates, update-after-query, negative values, single element, empty, huge ints), bad ranges leave state untouched, sibling-leak test, and 60 seeded random sequences of 400 mixed ops against a naive list oracle.
- 7 mutants caught: no length factor in `apply`, lazy overwritten instead of accumulated, no push in add, no push in query, lazy not cleared after push, reversed range accepted, wrong disjoint-case return.
- One of my own hand-written expectations (sibling-leak test) was wrong at first (`+50` instead of `+8*50`); the oracle tests would have exposed it either way.

## Benchmark (pure Python, 50/50 mix of random range-add and range-sum)
| n | ops | naive | segment tree | speedup |
|---|---|---|---|---|
| 1,000 | 2,000 | 0.039 s | 0.063 s | 0.6× (tree is slower!) |
| 10,000 | 2,000 | 0.376 s | 0.090 s | 4.2× |
| 100,000 | 500 | 0.801 s | 0.020 s | 39× |

At small n the naive slice-and-sum is faster because it runs in C and the tree pays Python recursion overhead; the tree wins from roughly n ≈ 2–5 thousand here. Times vary per run.

## Notes
- Recursive implementation; depth is only log2(n), so no recursion-limit problem.
- Only add + sum. Range-assign, min/max would need different lazy tags.
- This is also the "range update" companion to a Fenwick tree/prefix sums (which only handle point update + range sum cheaply).
