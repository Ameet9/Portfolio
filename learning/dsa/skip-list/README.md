# Skip List from scratch (+ a Redis-style sorted set)

A skip list is a sorted linked list with random "express lanes": each node is promoted to the next level with probability *p*, so higher levels are sparser and a search can jump far, then drop down a level. No rotations, no rebalancing, O(log n) expected.

```bash
python -m pytest -q     # 21 tests
python bench.py
```

## What is here
| | |
|---|---|
| `SkipList` | `insert`, `search`, `delete`, `rank`, `kth`, `iter_from`, `render`, `check_invariants`. Unique ordered keys; `max_level` cap, tunable `p`, seedable RNG |
| `ZSet` | Redis ZSET semantics on top, keyed by `(score, member)`: `add_score`, `get_rank`, `range_by_score`, `range_by_rank`, `score`, `remove` |

**Spans (beyond the brief):** the brief's `get_rank` walks level 0 and counts hops, which is O(n). Like Redis, every pointer here also stores how many bottom-level nodes it skips, so `rank`/`kth` are O(log n) too. The cost is more bookkeeping in `insert`/`delete`, and that is where the bugs live, so `check_invariants()` verifies every pointer's span against a from-scratch recount, and the randomized test runs it throughout.

## The picture (20 values, `render()`)
```
L2 |   .   3   8   .   .   .   .  32   .   .   .   .   .   .   .   .   .   .   .   .
L1 |   0   3   8  12  15  17   .  32   .  49   .  57   .   .  63  72   .   .   .   .
L0 |   0   3   8  12  15  17  26  32  48  49  55  57  60  62  63  72  77  83  97  98
```
Top lane is sparse, bottom lane has everything.

## Verified
- Random insert/delete workloads (4,000 ops) against a sorted-list model: contents, `search`, `rank`, `kth` identical, invariants checked every few ops.
- ZSet against a dict + `sorted()` oracle over 3,000 random ops: full ordering, ranks, `range_by_score` identical.
- Coin statistics: with 40,000 draws, P(level >= k) is within 1.5 points of 0.5^(k-1); each level holds 44-56% of the level below; `p=0.25` gives sparser lanes; `max_level` is honoured.
- **Worst case** (every flip lands on level 1, via a test hook): still correct, but searching for the last key walks 499 steps of 500. That is the O(n) tail the interview question asks about, shown rather than described.

## Measured (`bench.py`, one machine, pure Python)
Comparisons are the honest metric (they don't depend on the interpreter):

| n | skip-list steps per search | linear scan (avg) | log2 n |
|---|---|---|---|
| 1,000 | 9.1 | 500 | 9 |
| 10,000 | 12.8 | 5,000 | 13 |
| 100,000 | 16.0 | 50,000 | 16 |
| 1,000,000 | 24.1 | 500,000 | 19 |

Wall clock, n inserts + n searches (naive = append and re-sort per insert, `in` per search):

| n | naive list | skip list |
|---|---|---|
| 1,000 | 9.4 ms | 10.0 ms |
| 5,000 | 178 ms | 81 ms |
| 20,000 | 3,931 ms | 326 ms |

**At n = 1,000 the plain list is as fast as the skip list**, because `list.sort` and `in` run in C and the skip list is Python bytecode. The win appears from a few thousand elements. (My first run of this benchmark showed the skip list about 60x *slower*; that was garbage-collecting a previous 1M-node list inside the timed region, a measurement bug, now fixed.)

`ZSet.get_rank` on 100,000 members: 200 lookups in about 2 ms with spans, versus roughly 6-7 s extrapolated (20 timed, scaled x10) for the walk-level-0 version.

## Notes for the interview questions
- **Why skip list over a red-black tree:** similar expected cost, much simpler code (no rotations), and local pointer updates make fine-grained or lock-free concurrency more tractable. Range scans are a plain linked-list walk.
- **Worst case O(n), expected O(log n):** the probability of a badly unbalanced structure falls off exponentially in n.
- **Why cap levels:** about log2(n) levels suffice; default 16 serves roughly 65k elements at p=0.5 (Redis uses 32 levels with p=0.25).
- **p tuning:** smaller p means fewer pointers (less memory) but a longer walk per level.

## Limits
Single-threaded, no locking. Keys must be mutually comparable and unique (ZSet gets uniqueness from the member name). Scores are floats; NaN and bools are rejected. Not persisted. The `steps` counter exists only for the benchmark.
