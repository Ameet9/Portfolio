# IndexCraft

An in-memory **B-Tree** (the structure behind most database indexes), minimum degree `t`: every non-root node holds `t-1 .. 2t-1` sorted keys, an internal node with `k` keys has `k+1` children, all leaves are at the same depth.

- `insert` uses **proactive splitting**: a full node is split on the way down, so one top-down pass is enough and a split never has to propagate back up. Only a root split makes the tree taller, which is why every leaf stays at the same depth.
- `get`, `in`, `items()`/iteration (sorted), `range(lo, hi)` (inclusive, seeks with bisect and only descends into subtrees that can hold matches), `height()`, `node_count()`, `splits` counter, and `validate()` which asserts every invariant (occupancy, sorted keys, key ranges per subtree, child counts, equal leaf depth, size).
- Keys are unique; re-inserting replaces the value.

```
python -m pytest -q   # 47 tests
python heights.py     # height vs log2(N)
```

## Height vs a balanced binary tree (random insert order)
| N | log2 N | t=2 | t=10 | t=50 | t=200 |
|---|---|---|---|---|---|
| 1,000 | 10.0 | 8 | 3 | 2 | 2 |
| 10,000 | 13.3 | 11 | 4 | 3 | 2 |
| 100,000 | 16.6 | 13 | 5 | 3 | 2 |
| 1,000,000 | 19.9 | 16 | 6 | 4 | 3 |

Why it matters for databases: a node is sized to a disk page, so each level costs one page read. A million keys in 3–4 reads instead of ~20.

## Verified
- 47 tests: invariants checked after **every** insert for t in {2,3,4,8} and ascending/descending/random order; 25 random sequences against a `dict` oracle incl. range queries; root-split timing (exactly the 2t-th key); duplicates don't change structure; height bound `1 + log_t((n+1)/2)` on 100k sorted inserts with t=50; `validate()` itself shown to detect corruption.
- 10 mutants caught (wrong median, median duplicated, children lost, no right-descent after split, root/child split one key late, duplicate counted as new, exclusive range end, range without seek, iteration dropping the last child).

## Not built / notes
- **No delete** (borrow/merge/rebalance is the hard half of a B-Tree). No B+Tree leaf links, no disk persistence, no concurrency.
- Python list-based nodes: timings here would not reflect a real disk-based index, so I report heights, not speed.
