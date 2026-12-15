# Brightest Region Finder: Kadane's algorithm in 1D and 2D

```
python -m pytest -q                      # 27 tests
python make_sample.py sample.png         # synthetic image with a bright blob at a known place
python cli.py sample.png out.png         # red box around the brightest rectangle
python cli.py gradient.png out.png --shift 60
python bench.py
```
Needs Pillow for the image part only (`kadane.py` has no dependencies).

## The idea in three lines
1. **1D** (`kadane`): at each element either *extend* the running sum or *restart* here. A non-positive running sum can never help, so restart. One pass, O(n), O(1) space; tracks `start`/`end` so it returns the subarray, not only the sum.
2. **2D** (`max_submatrix`): fix a `(top, bottom)` row pair, add the rows between into one array of column sums, run 1D Kadane on it. A column range of that array is exactly a rectangle. O(R² · C).
3. **Image**: pixels are all positive, so "whole image" would win. Subtract the mean first (done in exact integers as `pixel*N - sum`) so dark pixels count against a region.

## Conventions (the edge cases interviewers ask about)
Non-empty region required (empty input raises `ValueError`); all-negative input returns the single least-negative element; ties go to the earliest, shortest region; ragged matrices are rejected.

## Verification
- 1D: 2,000 random arrays vs an O(n³) brute force, **and** each returned `(start, end)` is checked to really sum to the reported value.
- 2D: 150 random matrices for each of 8 shapes (including 1×N, N×1, tall, wide) vs an O(R²C²) prefix-sum brute force, with the same boundary check.
- Product follow-up (`max_product_subarray`: track running max *and* min) vs brute force on 1,000 random arrays.
- Image: finds the known blob with IoU > 0.85 on a 320×240 image downscaled to 160 px, which also exercises the coordinate mapping back to the original.

## Measured (`bench.py`, pure Python, one machine)
| n × n | brute force | 2D Kadane | speed-up |
|---|---|---|---|
| 20 | 12 ms | 0.7 ms | 16× |
| 40 | 190 ms | 6.1 ms | 31× |

Looping over the *smaller* dimension matters too: on a 400×20 matrix, pairing rows (400²/2 pairs) took 340 ms; transposing first (20²/2 pairs) took 16 ms, 21× faster, same answer. `max_submatrix` does that automatically: O(min(R,C)² · max(R,C)).

## A finding worth knowing: "brightest" depends on the threshold
Max-*sum* is not a blob detector. On `gradient.png` (background brightening to the right plus a small, very bright blob), plain mean-centring returns **x[170,320) y[0,240)**, the whole bright side, because a large area slightly above the mean out-scores a small area far above it. Raising the bar with `--shift 60` (pixels must exceed the mean by 60 levels to count) returns the blob **x[200,260) y[60,110)** exactly. On the flat-background `sample.png` the default already finds it. Both outputs are in `gradient_plain.png`, `gradient_shift60.png`, `sample_out.png`. A test pins this behaviour.

## Limits
- Pure Python, so images are downscaled to ≤160 px on the longer side (box filter) before searching; the box is mapped back, so edges are accurate to about one working-grid cell (e.g. 2 px on a 320 px image).
- Returns one best rectangle. Finding several bright regions would mean masking the winner and repeating.
