# CityScape — Trapping Rain Water, three ways

`water[i] = max(0, min(maxLeft[i], maxRight[i]) - height[i])` (the left/right maxima include the building itself, so the bound is never below it).
(Earlier, related projects: [rain-catcher](../rain-catcher/README.md), [trapping-rain-water](../trapping-rain-water/README.md).)

| Approach | Time | Extra space | Idea |
|---|---|---|---|
| `brute_force` | O(n²) | O(1) | rescan both directions for every index |
| `dp` | O(n) | O(n) | precompute prefix/suffix max arrays once |
| `two_pointers` | O(n) | O(1) | move the pointer whose side has the smaller max |

**Why two pointers is correct:** if `h[l] <= h[r]`, then the right side already contains a wall at least `h[r] >= h[l]` tall, so the water at `l` is bounded only by `lmax` (whatever taller wall may still hide further right cannot lower that bound). Process `l`, move it inward, repeat symmetrically.

```
python cityscape.py "0,1,0,2,1,0,1,3,2,1,2,1"
       #
   #~~~##~#
 #~##~######
------------
trapped water: 6
```

## Measured (`python bench.py`, random heights 0–1000, pure Python, one run each)
| n | brute force | DP | two pointers |
|---|---|---|---|
| 1,000 | 0.030 s | 0.0009 s | 0.0006 s |
| 10,000 | 2.51 s | 0.0082 s | 0.0059 s |
| 100,000 | skipped | 0.073 s | 0.047 s |
| 1,000,000 | skipped | 0.81 s | 0.49 s |
Brute force grows ~85× for a 10× larger input (quadratic); the other two stay linear. Two pointers is ~1.6× faster than DP here (no arrays to build).

## Verification
- 354 tests pass: classic examples, 11 edge cases with exact answers, 300 random skylines where all three agree, an **independent row-by-row simulation** as a fourth oracle, invariants (water ≥ 0 and never above the lower wall), no input mutation, exact ASCII picture, CLI.
- Mutation checks caught: brute-force bound excluding the building itself, wrong suffix max in DP, moving the wrong pointer, not accumulating the running max, validation removed. `while l <= r` instead of `l < r` survives because it is equivalent (the meeting cell adds 0).
- Not done: the 2-D variant (Trapping Rain Water II) — outline: min-heap over the border cells, always expand the lowest boundary, like Dijkstra's frontier.
