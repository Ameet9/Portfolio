# Skyline Stacker: LIS in O(n log n)

Given boxes `(width, height)` in order, find the longest stack where each box is **strictly narrower** than the one below. Two solutions, cross-checked against each other on 500 random inputs (heavy on width ties).

```bash
pytest
python bench.py
```

## Result (random boxes, one run)
| n | O(n²) DP | O(n log n) | 
|---|---|---|
| 100 | 0.9 ms | 0.07 ms |
| 1,000 | 77 ms | 0.7 ms |
| 10,000 | 7.06 s | 7.7 ms |

10x the input costs the quadratic version ~100x and the fast one ~10x.

## How it works
- **`stack_quadratic`**: `dp[i] = 1 + max(dp[j])` over earlier boxes `j` that are wider; `parent[i]` records the best `j`, and a backwards walk prints the chain.
- **`stack_fast`**: `tails[k]` = the smallest possible top of any valid stack of length `k+1`. Each box binary-searches its slot; keeping the smallest top leaves the most room for later boxes. `tails` itself is **not** a real stack (it mixes boxes from different chains), so reconstruction stores `tail_idx[k]` (which box occupies slot k) and sets `parent[i] = tail_idx[k-1]` at placement time. That predecessor stays valid even after `tail_idx` is later overwritten.
- **Strictness**: widths are negated so "strictly decreasing" becomes "strictly increasing", then `bisect_left`: an equal value replaces the tail instead of extending it, so ties never stack. `bisect_right` would allow equal widths (non-strict). Tested with all-equal widths.

## Scope note
"Tallest" here means **most boxes** (the LIS framing in the brief). If you want the largest *sum of heights*, that is weighted LIS: O(n²) DP, or O(n log n) with a Fenwick tree / sorted map on width. Rotation / 3D boxes (width x depth x height) would add orientations and sort by base area first; not implemented.

## Same pattern elsewhere
Longest run of rising prices (as a subsequence), longest chain of mutually compatible library versions, and "Maximum Length of Pair Chain" / Russian-doll envelopes (sort by one key, LIS on the other) are all this problem. Task scheduling with strictly growing priorities is the same shape.
