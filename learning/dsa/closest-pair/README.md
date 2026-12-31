# ClosestPair — closest pair of points, divide & conquer

`closest_pair_brute` (all pairs, O(n²)) and `closest_pair` (sort by x once, split at the median, recurse, then scan a y-sorted strip of width `d` around the dividing line). Distances are compared squared (exact for integer coordinates); duplicates give distance 0.

**The "≤ 7" claim, measured:** `Stats.max_lookahead` records how many following strip points any point is compared with before the y-gap alone exceeds `d`. On 200 000 random points it was **2**; on a dense 40×40 integer grid ≤ 7 (asserted in tests). The textbook bound of 7 comes from packing: a d×2d box can hold at most 8 points that are pairwise ≥ d apart (each d×d half has at most 4, one per corner), so a point never needs to look at more than the next 7 in y-order. I did not re-derive or test the packing proof itself; only the measured lookahead.

## Measured (`python bench.py`, uniform random points, this machine)
| n | brute | divide & conquer |
|---|---|---|
| 100 | 3.2 ms | 0.5 ms |
| 1 000 | 0.33 s | 5.3 ms |
| 10 000 | **27.4 s** | 68 ms |
| 200 000 | (not run) | 2.0 s |

(The plan guessed 0.8 s brute force at 10 000 points; in pure Python 50 M pair evaluations take ~27 s.) Distances agree with brute force at every size.

## Honest complexity note
The strip is re-sorted by y at every recursion level, so this implementation is O(n log² n), not the textbook O(n log n) (which passes y-sorted lists up like merge sort). I left it simple; the measured speed is already ~400× brute force at 10 000.

## Verification
75 pytest tests: known cases, <2 points rejected, duplicates (incl. in 2–3-point base cases), identical points, collinear (vertical/horizontal), pair straddling the dividing line, equal-x ties, floats/negatives, input not mutated, returned pair realises the returned distance, 60 random seeds (small integer grids force ties) vs brute force, clustered/adversarial sets, lookahead bound, base-case use, 50 000 points < 5 s. 12 hand-made mutants: 10 caught at first; the 2 survivors (brute-force tie handling in 2–3-point base cases; the lookahead statistic) were killed by new tests. Not verified: 3D, k closest pairs, coordinates at float-precision extremes.
