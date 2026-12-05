# Sudoku Solver (Backtracking + MRV)

```bash
python sudoku.py                    # sample puzzle, attempts with and without MRV
python sudoku.py "<81 chars, . = empty>"
python -m pytest -q
```

## Backtracking template

```
choose  : board[r][c] = n
explore : if solve(board): return True
un-choose: board[r][c] = 0      # without this the parent sees a corrupted board
```

N-Queens, permutations, subsets, word search and combination sum are the same skeleton; only the constraint check and the base case change.

## Optimisation: MRV

Pick the empty cell with the fewest legal digits first. A cell with 0 candidates fails immediately and a cell with 1 is forced, so doomed branches die early. Same algorithm, far fewer attempts: run `python sudoku.py` and compare the two lines.

## Decisions

- The initial grid is validated: conflicting givens raise `InvalidPuzzle` instead of "solving" an impossible board.
- `Stats` counts attempts and backtracks; optional board snapshots every N attempts give the step visualizer data.
- Worst case is `O(9^m)` for `m` empty cells; pruning makes practice far better than the bound.
