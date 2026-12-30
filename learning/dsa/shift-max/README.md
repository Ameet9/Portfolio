# ShiftMax: weighted job scheduling

Chooses the highest-total-weight set of non-overlapping jobs (shifts, meetings, GPU reservations) with dynamic programming over end-sorted jobs and a binary search for each job's latest compatible predecessor. O(n log n). Jobs that merely touch (one ends when the next starts) are compatible.

```bash
python bench.py           # scaling
python -m pytest -q       # 11 tests
```

## Idea (`shiftmax.py`)
1. Sort by end time. For job `i`, `p[i]` = how many jobs finish at or before its start, found with `bisect_right`.
2. `best[i] = max(best[i-1], weight[i] + best[p[i]])`: skip job `i`, or take it and add the best schedule that ended before it.
3. Walk back through the `take` flags to recover which jobs were chosen, not just the total.

**Why not greedy:** the classic "earliest finish first" is optimal only when every job is worth the same. A 1-weight job that ends first blocks a 50-weight job; a test shows greedy returns 1 and the DP returns 50.

## Measured (pure Python, one laptop)
| jobs | seconds |
|---|---|
| 1,000 | 0.002 |
| 10,000 | 0.022 |
| 100,000 | 0.32 |
| 400,000 | 1.8 |

Growth is slightly worse than linear, which fits n log n plus sorting and object overhead. These are single runs, not averaged.

## Tests
Empty/single, touching jobs, heavier-wins, the greedy counterexample, no overlap in the output on 200 random jobs, **400 random small cases checked against brute force over all subsets**, zero weights and end-time ties, input not mutated and order independent, invalid jobs rejected. **Mutation check:** treating touching jobs as overlapping (`bisect_left`) fails the tests.

## Limits
- Weights are non-negative; start/end are compared as given, with no time-zone logic.
- One resource. Two machines means a different problem (interval partitioning / k-colouring).

## Interview answers
- **Why does sorting by end time work?** It makes "the compatible prefix" a contiguous range, so the predecessor is one binary search.
- **Recurrence:** `best[i] = max(best[i-1], w[i] + best[p[i]])`.
- **Complexity:** O(n log n) for the sort plus n binary searches, O(n) for the DP.
