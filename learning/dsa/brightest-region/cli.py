"""python cli.py in.png out.png [--max-side 160]  ->  draws a red box around the brightest region."""
import argparse
import time

from brightest import DEFAULT_MAX_SIDE, draw_region, find_brightest

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("src"); p.add_argument("dst")
p.add_argument("--max-side", type=int, default=DEFAULT_MAX_SIDE, help="downscale so the longer side is at most this")
p.add_argument("--shift", type=int, default=0, help="pixel levels above the mean a pixel must be to count as bright")
a = p.parse_args()
t = time.perf_counter()
region, (w, h) = find_brightest(a.src, a.max_side, a.shift)
draw_region(a.src, a.dst, region)
print(f"image {w}x{h}: brightest region x[{region.left},{region.right}) y[{region.top},{region.bottom}) "
      f"in {time.perf_counter() - t:.2f}s -> {a.dst}")
