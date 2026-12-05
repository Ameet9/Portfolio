# FlowMax: network bandwidth allocator (max-flow)

```bash
python flowmax.py sample-network.txt s t
pytest
```

Input is one `from to capacity` per line. Output is the max flow, the **saturated links** (your real bottlenecks) and the **min cut**.

## Algorithm (Edmonds-Karp)
1. Model as `graph[u][v] = capacity`; keep a **residual graph** alongside.
2. BFS for a shortest path using only edges with residual capacity > 0 (an *augmenting path*).
3. Bottleneck = minimum residual capacity on that path.
4. Subtract it from each forward edge and **add** it to each reverse edge. The reverse edge lets a later path undo an earlier bad routing; leaving it out is the classic first-time bug.
5. Repeat until BFS finds no path. The sum of bottlenecks is the max flow.

BFS (shortest path) bounds augmentations at O(VE), so the total is O(V E^2) regardless of capacity values; DFS-based Ford-Fulkerson can be far slower on adversarial capacities.

## Verification
- CLRS example (known answer 23), disconnected graph, parallel edges, validation errors.
- Flow conservation and capacity constraints on the returned flow.
- **Max-flow min-cut theorem as an oracle:** 40 random graphs compared against a brute-force minimum cut over all node subsets.

## Limits
Integer capacities only; edges are directed; parallel edges are merged; there is no multi-source/sink support (add a super-source).
