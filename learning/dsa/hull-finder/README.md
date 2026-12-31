# HullFinder — convex hull (Graham scan / monotone chain)

Sort points once, build the lower and upper hulls with a cross-product turn test, popping non-left turns (`<= 0`, so collinear points on edges are dropped). Output is counter-clockwise from the lowest-leftmost point; duplicates are ignored; ≤2 distinct points are returned as-is; all-collinear input returns the two endpoints. `hull_area` uses the shoelace formula. O(n log n).

## Verified
`python -m pytest -q` — 95 tests: 80 random point sets on a small grid (many collinear/duplicate cases) compared with an O(n³) supporting-line oracle, strict convexity and containment checks, floats, 52 000 points. Mutation check: 12 mutants, 9 caught; the 3 survivors are equivalent (`<=1` vs `<=2` early return, the all-collinear fallback, and `abs` on an already-CCW area — the last now also has an orientation test).

## NOT verified
- Exact only for integers/exactly representable floats: near-collinear float points can make `cross` round the wrong way (no robust predicates).
- 2D only; no incremental/dynamic hull.
