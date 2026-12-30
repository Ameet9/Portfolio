# NetGuard: critical connections (bridges) and critical servers (articulation points)

Finds every single point of failure in a network with Tarjan's low-link DFS, in one pass, O(V+E).

```bash
python cli.py                 # demo network, or: python cli.py edges.txt  (one "a b" per line)
python bench.py               # Tarjan vs brute force
python -m pytest -q           # 14 tests
```

## The two numbers
- `disc[v]`: when the DFS first reached `v`.
- `low[v]`: the earliest `disc` reachable from `v`'s subtree through tree edges plus at most one back edge.
- Edge `(u, child)` is a **bridge** when `low[child] > disc[u]`: nothing under `child` can sneak back to `u` or above.
- A non-root `u` is an **articulation point** when some child has `low[child] >= disc[u]`. It is `>=` because reaching `u` itself is not enough once `u` is removed.
- The DFS root is a cut vertex only if it has two or more DFS children.

## Details that are easy to get wrong
- **The DFS skips the edge it arrived by (by edge id), not "the parent vertex".** Skipping the parent vertex reports two parallel links between the same servers as one bridge. A test covers this.
- **Self-loops are ignored and duplicate or reversed edges are parallel links**, so they never become bridges.
- **The DFS is iterative.** A 100,000-server chain works without touching the recursion limit (tested).
- **Disconnected graphs and isolated nodes** are handled, so each component is searched separately.

## Measured
Random connected graphs. Both methods agree on every result.

| V | E | Tarjan | Brute force (remove each edge/vertex, recount components) |
|---|---|---|---|
| 100 | 150 | 0.8 ms | 20 ms (25x) |
| 400 | 600 | 1.5 ms | 311 ms (203x) |
| 1,600 | 2,400 | 5.2 ms | 6.5 s (1,242x) |

The brute force costs O(E·(V+E)) and the gap grows with size.

## Tests
- The LeetCode 1192 example, cycles, trees, paths and stars.
- A hand trace of the low values.
- A case where `>=` vs `>` matters: two triangles sharing a vertex have no bridge, but the shared vertex is a cut vertex.
- 600 random graphs (with loops and duplicates) compared against the brute-force oracles.
- A rough linear-time check.

## Link to system design
A bridge is a link with no redundancy, and a cut vertex is a server whose failure splits the network. Only those are worth adding a second path or replica to. Adding redundancy to a link that isn't a bridge buys nothing.

## Limits
- Undirected graphs only. Directed graphs need strongly connected components, which is a different algorithm.
- Only single failures are found. It does not find the cheapest set of links to add, or pairs of links that fail together.
- The timing is Python wall-clock on one laptop. The ratios matter more than the absolute numbers.
