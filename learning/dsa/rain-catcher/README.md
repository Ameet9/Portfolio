# RainCatcher: Trapping Rain Water, four ways

```bash
pytest                                  # 60 tests
python bench.py
python cli.py 0 1 0 2 1 0 1 3 2 1 2 1   # ASCII picture + total
```
(`dsa/trapping-rain-water` from Sept 27 has brute force and two-pointer only; this adds prefix/suffix arrays, a monotonic stack, validation, an oracle-style test suite and a larger benchmark.)

## The rule
Water above bar `i` = `min(maxLeft, maxRight) - h[i]` (both maxima include the bar itself, so it is never negative). Every version computes that; they differ only in how.

| version | time | space | idea |
|---|---|---|---|
| `brute` | O(n²) | O(1) | rescan both sides per bar: the rule, stated plainly |
| `prefix_suffix` | O(n) | O(n) | precompute running maxima: trade memory for not rescanning |
| `two_pointer` | O(n) | O(1) | walk inward from the smaller side |
| `mono_stack` | O(n) | O(n) | pop a "floor" when a taller bar closes a valley; adds water layer by layer (width x bounded height) |

**Why two-pointer is correct:** if `left_max <= right_max`, a wall at least `left_max` tall exists to the right of the left pointer (at `right_max` or beyond), so `min(maxLeft, maxRight)` for that bar is exactly `left_max`; its water is final and the pointer can advance. Otherwise the same argument holds on the right. Whichever side has the smaller max is the one that is fully determined.

**Stack link:** the same "how far until something taller" structure powers Next Greater Element and Largest Rectangle in Histogram.

## Benchmark (random heights 0-1000, one run)
| n | brute | prefix/suffix | two-pointer | stack |
|---|---|---|---|---|
| 1,000 | 31.9 ms | 1.5 ms | 0.5 ms | 1.1 ms |
| 10,000 | 3.62 s | 7.5 ms | 3.4 ms | 5.9 ms |
| 100,000 | skipped (O(n²), hours) | 66 ms | 35 ms | 64 ms |

All four agree wherever they all ran. Brute is skipped at 100k on purpose.

## Verification
Known cases (LeetCode 42, empty, single bar, monotonic slopes, flat, deep pit) on all four; 2,000 random arrays where all four must agree; invalid input (negative, float, string, bool) raises `ValueError`; inputs are not mutated; 200,000-bar input; ASCII art water count equals the computed total.

## Limits
Non-negative integer heights, unit-width bars. Negative heights are rejected rather than reinterpreted. A streaming version can't use two-pointer (needs both ends); the stack variant can process arrivals but defers water for valleys not yet closed on the right.
