# InversionCount

An **inversion** is a pair `i < j` with `a[i] > a[j]`. The count says how far an array is from sorted (0 = sorted, n(n−1)/2 = reversed), and it equals the minimum number of adjacent swaps needed to sort it.

- `merge_count(a)` → `(sorted, inversions)`: merge sort that counts while merging. When the next pick comes from the right half *before* the rest of the left half, that one element is smaller than **every remaining left element** (the left half is sorted), so add `len(left) − i` in O(1). On equal values take the LEFT element first, because equal pairs are not inversions (strict `>`). Iterative bottom-up, so 10⁶ elements don't hit the recursion limit.
- `brute_force`: the O(n²) oracle. `fenwick_count`: the other classic (Fenwick/BIT over compressed ranks, scanning right to left).
- `min_adjacent_swaps`, `kendall_tau_distance` / `kendall_tau_correlation`: how many pairs two rankings disagree on (re-label by the position in the other ranking, then count inversions); correlation is `1 − 2d / (n(n−1)/2)`.

```
python -m pytest -q   # 61 tests
python bench.py
```

## Benchmark (random floats, pure Python)
| n | brute force | merge | Fenwick |
|---|---|---|---|
| 1,000 | 0.051 s | 0.002 s | 0.002 s |
| 5,000 | 1.39 s | 0.016 s | 0.013 s |
| 10,000 | 4.76 s | 0.031 s | 0.026 s |
| 100,000 | skipped (~8 min) | 0.42 s | 0.40 s |
| 1,000,000 | skipped | 5.8 s | 5.9 s |

Brute force grows ×3.4 from 5k to 10k... (quadratic would be ×4); merge grows ~13× for each 10× in n (n log n predicts ~11.5×). The two O(n log n) methods are within noise of each other in Python.

## Verified
- 61 tests: tiny known cases, sorted/reversed maximum for n up to 1,000, all-equal, duplicates (strict `>`), input not mutated, merge sort **stability**, strings/floats/negatives, **all 120 permutations of 5**, 1,000 random arrays (many duplicates) vs brute force and Fenwick, non-power-of-two sizes, n = 300,000 reversed gives exactly n(n−1)/2, Kendall tau vs the pairwise definition, symmetry and input validation.
- 9 mutants caught: ties counted as inversions, `+1` instead of batch, off-by-one, wrong element copied, last chunk dropped, Fenwick counting equals, Kendall relabelled the wrong side, no same-items check, wrong tau scale.

## Notes
- Space is O(n) for the merge buffers; the O(1)-extra-space question has no good answer here (in-place merging is complicated, and Fenwick still needs O(n) for ranks).
- Counts can exceed 32 bits (≈5×10¹¹ for n = 10⁶): fine in Python, a classic overflow bug in C++/Java if you use `int`.
