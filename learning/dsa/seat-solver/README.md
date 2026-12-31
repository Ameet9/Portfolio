# SeatSolver — N-Queens: backtracking, then bitmasks

* `solve_backtrack`: choose → explore → **explicit un-choose**, with sets for used columns, `row+col` ("/") and `row-col` ("\") diagonals (O(1) conflict checks).
* `solve_bitmask`: the three sets become integers; free squares = `~(cols|d1|d2) & full`; iterate set bits with `avail & -avail`; diagonals shift one bit per row (`d1<<1`, `d2>>1`).
* `count_bitmask`: counting only. `count_symmetric` (stretch): row-0 queen only in the left half, ×2, plus the middle column once for odd N.
* `render` prints an ASCII board; `is_valid` is an independent checker used as the test oracle.

## Measured (`python bench.py`, seconds, Python 3.14, this machine)
| N | solutions | backtrack (boards) | bitmask (boards) | count only | count + symmetry |
|---|---|---|---|---|---|
| 8 | 92 | 0.004 | 0.001 | 0.001 | 0.000 |
| 10 | 724 | 0.064 | 0.019 | 0.016 | 0.009 |
| 12 | 14 200 | 1.734 | 0.541 | 0.452 | 0.221 |

Bitmask ≈ 3× faster than the set version at N=12; symmetry about halves the counting time again (not boards: this version only counts). Growth is ~×5 per +1 in N, i.e. clearly super-exponential-looking in this range; I did not fit a curve.

## Verification
21 pytest tests: counts for N = 0…10 and 12 against the known sequence (92 for N=8) for all four functions, every board independently validated and distinct, set equality between the two solvers for N ≤ 9, first lexicographic solution, rendering, input validation, closure of the solution set under mirror/transpose symmetry. 15 hand-made mutants: 14 caught first time; the survivor (the permutation check inside `is_valid`) was killed by a new test, so now all 15. Not verified: N > 12 timings; very large N recursion/memory.
