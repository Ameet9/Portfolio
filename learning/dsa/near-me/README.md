# NearMe

k-nearest-neighbour search with a **KD-tree**, plus a geographic wrapper ("places near me").

- `KDTree(items)`: builds by median split on cycling axes (any dimension). `nearest(q, k, max_dist)` descends to the query, then on the way back visits the far side only if the splitting plane is within the current k-th best distance. A bounded max-heap holds the best k. `within(q, radius)` (inclusive).
- `PlaceIndex`: lat/lon → 3-D unit-sphere points, so straight-line (chord) distance ranks exactly like great-circle distance and there is **no antimeridian wrap-around bug**; results are converted back to km. Raw lat/lon in a 2-D tree gets this wrong (tested: a point at lon −179.5 would call Honolulu closer than Fiji, which is just across the date line).
- CLI: `python nearme.py 20 -170`.

```
python -m pytest -q    # 47 tests
python bench.py
```

## Benchmark (pure Python, 2-D uniform points, k=5, 100 queries)
| n | brute force | KD-tree | speedup | nodes visited / query |
|---|---|---|---|---|
| 1,000 | 1.28 ms | 0.079 ms | 16× | 29 |
| 10,000 | 13.1 ms | 0.078 ms | 167× | 33 |
| 100,000 | 123 ms | 0.094 ms | 1,309× | 38 |

Build: 0.76 s for 100k points (sorts at every level, O(n log² n)).

**The curse of dimensionality, measured** (10,000 points, fraction of nodes visited per k=5 query): d=2 0.3%, d=3 0.6%, d=8 19.8%, **d=16 99.8%**. In high dimensions the tree degenerates into a brute-force scan with extra overhead; use approximate methods (HNSW, LSH) there.

## Verified
- 47 tests: validation (dims, NaN/inf, k, radius), a hand-computed example (my first expectation had two neighbours swapped; fixed), k > n, duplicate points, equal-coordinate ties, 1/2/3/5-D random queries vs a brute-force oracle (32 seeded runs), integer-grid ties, inclusive radius, pruning efficiency (<100 of 20,000 nodes), collinear 3,000 points, geography (unit vectors, chord→km equals haversine, antimeridian, 60 random queries vs brute-force haversine, `max_km`).
- 10 mutants: 7 caught. Survivors, all analysed: strict `<` in the plane test and `<=` vs `<` on heap replacement only change which of two *equidistant* points is returned (equal distances, so equivalent for these assertions); "bound ignores k" is a genuinely **equivalent mutant** (while the heap isn't full it still contains the current node, whose distance is ≥ the plane distance, so the same branch is taken). "Always split on x" kept correct answers and survived until I tightened the pruning test to a visited-node budget (~28 average vs ~313 for that mutant); now caught.

## Not verified / notes
- Static tree: no insert/delete (rebuild instead). Recursive search, depth ≈ log2 n.
- Tie-breaking between equidistant points is arbitrary.
- Earth modelled as a sphere (haversine, up to ~0.5% error vs the WGS-84 ellipsoid).
