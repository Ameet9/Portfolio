# RooftopCatch — Trapping Rain Water II (2D)

Push all border cells into a min-heap and pop the lowest. Each unseen neighbour holds `max(0, level − height)` water and is pushed with `max(level, height)` — the effective water level can never fall below the wall you came over, and processing low-to-high guarantees the level is final. O(R·C·log(R·C)). `render` draws per-cell depth (`.` dry, digit capped at 9).

## Verified
`python -m pytest -q` — 164 tests: LeetCode examples, a hand-verified 4×4, a leaking border cell, flat/sloped/tiny grids, ragged input, 150 random grids against an independent fixpoint oracle, a 300×300 grid. Mutation check: 9 mutants, 8 caught; the survivor (the `rows < 3` early return) is equivalent because such grids have only border cells.

## NOT verified
- Integer heights only; no negative-height or 3D variant. The 300×300 run is a smoke test, not a benchmark.
