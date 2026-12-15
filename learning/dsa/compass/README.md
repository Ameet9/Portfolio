# Compass: BFS vs Dijkstra vs A* on a grid

```bash
python compass.py --show   # comparison table + ASCII maps (o = explored, * = path)
pytest
```

One engine, three algorithms. `dijkstra` is literally `astar` with `h = 0`, which is the "A* generalises Dijkstra" answer made concrete. `bfs` is the independent baseline.

## How A* works here
1. `g` = actual cost from start; `h` = Manhattan distance to goal; the min-heap orders by `f = g + h`.
2. A cell is only re-queued if a *cheaper* `g` is found; stale heap entries are skipped on pop (lazy deletion instead of decrease-key).
3. Ties on `f` break toward smaller `h` (closer to goal). Without this, an open grid makes A* expand almost as much as Dijkstra.
4. Path comes from a `came_from` map walked backward from the goal, O(path) memory instead of a full path per queued node.

## Sample result (50x50 open grid, (0,0) to (25,40))
| algorithm | cost | expanded |
|---|---|---|
| BFS / Dijkstra | 65 | ~1930 |
| A* (Manhattan) | 65 | 66 |

## Why Manhattan is admissible
With 4-directional moves, each step reduces Manhattan distance by at most 1, so it never overestimates. Weighted terrain (`weighted=True`, digits 2-9 in the maze) only raises real costs (minimum 1), so Manhattan stays admissible.

## Verification
- Hand-verified 4x4 maze, start == goal, unreachable goal, validation errors.
- 150 random mazes: BFS, Dijkstra and A* agree on cost.
- A* expands >5x fewer nodes than Dijkstra on a 40x40 open grid.
- `h = 0` gives identical cost *and* expansion count to Dijkstra.
- Inadmissible heuristic (10 x Manhattan) returns longer-than-optimal paths on random mazes.

## Limits
4-directional only; weighted mode charges the cost of the cell being entered; no jump-point search or bidirectional variant.
