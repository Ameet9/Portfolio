# Floyd-Warshall: all-pairs latency across a service mesh

Shortest latency between every pair of services, the actual route (via a next-hop matrix), and negative-cycle detection.

```bash
python cli.py                          # demo mesh: full matrix + an example route
python cli.py gateway ledger           # route and total latency between two services
python cli.py --random 12 --seed 3     # random mesh
python bench.py                        # Floyd-Warshall vs Dijkstra from every source
python -m pytest -q                    # 11 tests
```

## The recurrence
`D_k[i][j]` is the shortest i to j path that may use only nodes `0..k-1` as intermediate hops.
- Base case: the direct edge, `0` on the diagonal, `INF` if there is no edge (parallel links keep the cheapest).
- Step: `D_k+1[i][j] = min(D_k[i][j], D_k[i][k] + D_k[k][j])`. This is the loop `for k: for i: for j:`.
- **`k` must be the outer loop.** Pass `k` assumes every answer using waypoints below `k` is final. A test pins this with a minimal counterexample found by search: with `k` innermost, the chain 2 to 4 to 3 to 0 comes back `INF`, because two waypoints can't chain in one sweep.
- Path reconstruction: whenever `dist[i][j]` improves via `k`, set `next[i][j] = next[i][k]`. Walk `next` from the source to rebuild the route.

## Negative edges and cycles
- Negative weights without a cycle work (Dijkstra can't do them at all).
- If any `dist[i][i] < 0`, a negative cycle exists. The result then records which nodes are on it and which `(u, v)` pairs are *unbounded* (`-infinity`: they can route through a cycle). `path()` raises `NegativeCycleError` for those pairs only, and unaffected pairs still answer. In a latency mesh a negative cycle means a bad config value.

## Measured (pure Python, one laptop, results cross-checked as identical)
| V | edges | Floyd-Warshall | Dijkstra x V |
|---|---|---|---|
| 100 | 271 (sparse) | 226 ms | **18 ms** |
| 100 | 4,976 (dense) | 510 ms | **249 ms** |
| 200 | 807 (sparse) | 1.4 s | **0.7 s** |
| 200 | 19,957 (dense) | **3.6 s** | 5.0 s |
| 300 | 1,770 (sparse) | 8.4 s | **0.5 s** |

Dijkstra won 4 of 5 runs, by up to 17x on sparse graphs. Floyd-Warshall only won on the densest graph, and only by 1.4x, so do not expect a large gain. In compiled code or with NumPy vectorisation the crossover moves, and I did not measure that. The real reasons to choose Floyd-Warshall are negative edge weights, a very dense graph, or wanting simple code.

## Complexity
O(V^3) time and O(V^2) space, independent of the number of edges. Repeated Dijkstra is O(V·E log V), which wins whenever E is much smaller than V^2.

## Tests
- A hand-checked example with path reconstruction.
- Base-case matrix, parallel links, and self-loops (positive ignored, negative is a cycle).
- Negative edges that Dijkstra rejects.
- Negative-cycle pairs marked undefined and only those pairs.
- 400 random graphs with negative weights compared to Bellman-Ford from every source (both the cycle and no-cycle branches were hit), 100 non-negative graphs compared to Dijkstra, and 200 graphs where every reconstructed path's cost equals the reported distance.
- Input validation (bad nodes, NaN, infinity, strings, booleans).
- Mutation check: wrong next-hop update failed 2 tests, and disabling negative-cycle detection failed 4.

## Limits
- Dense matrices only. There is no sparse or NumPy version, so very large meshes are slow in Python.
- Distances are floats, so fractional latencies can produce tiny rounding differences when compared to other tools.
- Latency here is a static edge weight. A real mesh changes with load, so this is a planning tool and not a live router.
