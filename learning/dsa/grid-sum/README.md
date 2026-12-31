# GridSum — 2D Fenwick tree

Point update and inclusive rectangle-sum queries in O(log R · log C), with O(R·C) build from a grid.
`rect_sum` is inclusion–exclusion over four prefix sums. A naive-scan oracle is in the same module.

## Verified
`python -m pytest -q` — 25 tests (exhaustive small-grid comparison, randomized mixed operations on 7 shapes
against the naive oracle, incremental vs bulk build equality, bounds/validation, empty grid).
`python bench.py`: 500×500, 2000 mixed ops → Fenwick 33 ms vs naive scan ~3 s (~91×), identical answers.

## NOT verified
- No mutation run for this project. A 2D prefix-sum table (O(1) query, O(R·C) update) was not benchmarked.
- Integer values only; range updates (range-add / range-sum) are not supported.
