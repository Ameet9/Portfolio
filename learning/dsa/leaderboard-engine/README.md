# Leaderboard Engine: Fenwick trees for live ranks

Update a player's score and ask "what is the total score of everyone ranked below rank r?" in O(log M), no sorting.

```bash
pytest          # 15 tests
python bench.py
```
(`dsa/fenwick-tree` has the general-purpose tree and a page-view counter; this project applies it to ranking.)

## Design
- **Fenwick indexed by score value, not by player.** Two trees over score buckets: `counts[s]` (players with score s) and `sums[s]` (score mass). `set_score` removes the player from the old bucket and adds them to the new one: 4 point updates, O(log M), M = `max_score + 1` (default 1,000,000, so a bounded integer score is a stated precondition).
- `rank(p)` = 1 + number of players with a strictly higher score: one prefix query on `counts` (competition ranking, ties share a rank).
- `total_below_rank(r)` = sum of the lowest `n - r` scores. Fenwick **binary descent** (`find_by_count`) finds the boundary bucket, then `sums.prefix` plus `(remaining) * boundary_score` finishes it. Tie-breaking can't change this sum, so no tie-break order is needed.
- Fenwick basics: `i & -i` isolates the lowest set bit; update climbs with `i += lowbit`, query descends with `i -= lowbit`. Indexing is 1-based because `lowbit(0) = 0` would loop forever. `from_values` builds in O(n) by pushing each node into its parent.

## Verification
Fenwick prefix sums vs brute force under 1,000 random updates; O(n) build equals n updates; a 1,500-step random workload (inserts, updates, removals) on a leaderboard checked against a sort-every-time oracle for rank / total-below / top-k / k-th best, run with `max_score` of 5, 60 and 1000 so heavy ties are exercised. Invalid scores (negative, too large, float, string, bool, None) raise.

## Benchmark (one run)
| | brute force | Fenwick |
|---|---|---|
| prefix sum, 100,000 elements | 0.469 ms | 2.2 us (~210x) |
| `total_below_rank`, 1,000 players | 115 us (sort) | 12.6 us |
| `total_below_rank`, 10,000 players | 1,960 us (sort) | 10.7 us |
| `set_score` | n/a | ~10-11 us |

Fenwick cost stays flat as players grow 10x (it depends on M, not n); the sort-based oracle grows ~n log n. Python overhead dominates the absolute numbers.

## Limits
- Memory is O(M) regardless of player count; a huge score range needs coordinate compression or a different structure (order-statistic tree, skip list as in Redis sorted sets).
- Integer scores only; single-threaded (concurrent writers would need a lock around the four-update `set_score`).
- Range *updates* (add to a score range) would need the two-tree difference trick; not implemented.
