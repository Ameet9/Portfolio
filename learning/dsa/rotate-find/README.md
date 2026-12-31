# RotateFind — search in a rotated sorted array + circular log finder

`find_min`, `search` (unique values, O(log n)), `contains` / `find_min_with_duplicates` (the `a[lo]==a[mid]==a[hi]` case can't tell which half is sorted, so it shrinks by one and degrades to O(n)). `CircularLogFinder` is a fixed-size ring buffer of timestamped lines: once it wraps, its storage is a rotated sorted array and `find`/`line_at` binary-search it without copying.

## Verified
`python -m pytest -q` — 379 tests: every rotation × every target for several sizes, 250 random duplicate-heavy arrays and 100 unique ones against a linear oracle, a read-counting test (search over 100 000 elements < 100 reads; the duplicate worst case > 5 000), ring-buffer wrap/validation/oracle tests up to 4 500 writes. Mutation check: 17 mutants, 14 caught; 3 survivors equivalent (`>=` in `find_min` can't differ without duplicates; shrinking only one end is also correct).

## NOT verified
- Timestamps in the log finder are assumed unique and non-decreasing; equal timestamps return an arbitrary matching slot.
- No concurrency control on the ring buffer.
