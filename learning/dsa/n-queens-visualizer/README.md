# N-Queens Visualizer with Backtracking Trace

Solves N-Queens while printing every placement, dead end and backtrack on an ASCII board, then reports solution and backtrack counts. A bitmask solver shows the "make it faster" follow-up.

## Run

```bash
python nqueens.py 4              # full trace (small, readable)
python nqueens.py 6              # 4 solutions, long trace
python nqueens.py 8 --quiet      # 92 solutions, summary only
python nqueens.py 8 --first 1    # stop at first solution
python nqueens.py 10 --bench     # list solver vs bitmask solver
python -m pytest -q              # 23 tests
```

## How it works

- `positions[row] = col`: one queen per row, so a 1D list is enough.
- `is_safe`: no earlier queen in the same column or diagonal (`abs(row - r) == abs(col - positions[r])`).
- `solve`: for each column in the row, if safe: place, recurse, then **undo** (the backtrack).
- `solve_bitmask`: three integers (columns, `\` diagonals, `/` diagonals). Free squares = `full & ~(cols | d1 | d2)`; pick the lowest bit with `free & -free`; shift the diagonal masks per row.

## Results

| N | Solutions | Placements = backtracks | List solver | Bitmask |
|---|---|---|---|---|
| 4 | 2 | | | |
| 6 | 4 | 152 | | |
| 8 | 92 | 2,056 | | |
| 10 | 724 | | 0.98s | 0.02s (~45x) |
| 11 | 2,680 | | 5.6s | 0.12s (~48x) |

Placements equal backtracks here because a full search undoes every placement, including those that formed a solution.

## Interview notes

- Complexity is roughly O(n!) worst case; pruning and bitmasks improve the constant factor, not the exponential growth.
- Diagonal test: `abs(r1 - r2) == abs(c1 - c2)`.
- Same "choose, explore, unchoose" skeleton: Sudoku, permutations, subsets, word search.
