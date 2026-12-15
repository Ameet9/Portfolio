# A* Router: Dijkstra vs A* on a grid

Shortest delivery path on a grid (0 open, 1 wall, 4-directional moves, unit cost), solved by Dijkstra and A*, with an expansion count and ASCII picture of what each explored.

```bash
pytest          # 15 tests
python demo.py
```

## One function, one difference
`search(grid, start, goal, h)` orders a heap by `g + h(cell)`. With `h = 0` that is Dijkstra; with Manhattan distance it is A*. Everything else (lazy deletion of stale heap entries, parent pointers, closed set) is shared, so the measured gap is purely the heuristic. On equal `f`, the smaller `h` is popped first, which cuts needless expansions.

## Result (cells *expanded*, one seeded run)
| case | Dijkstra | A* |
|---|---|---|
| 20x20, 22% walls, cost 19 path | 233 | 24 |
| 213 solvable random 20x20 grids, 25% walls, corner to corner (avg) | 293 | 73 (75% fewer) |
| empty 100x100, straight 80-step line | 6,600 | 81 |

Both always return the same cost. Dijkstra's explored region is a blob around the start (`o` in the demo output); A*'s is a thin band toward the goal. The numbers depend on the grid; the tests assert only the claims (equal optimal cost vs BFS on 300 random grids, far fewer expansions on an open grid, fewer in aggregate on random ones).

## Correctness checks in the tests
- Cost equals plain BFS on 300 random grids, including unreachable ones (BFS is the right oracle: unit costs).
- Manhattan is admissible: `h(cell) <=` true remaining distance for every reachable cell on random grids.
- **Counter-example on purpose:** multiply the heuristic by 10 and A* returns an 18-step path where 16 is optimal. That is why admissibility is what keeps A* correct, not just fast.
- Invalid input (empty/ragged grid, out of bounds, start or goal on a wall) raises `ValueError`.

## Notes
- Manhattan is only admissible for 4-directional moves. With diagonals use Chebyshev (or octile for sqrt(2) diagonal cost). Not implemented.
- BFS beats both when every edge costs the same and you don't need a heuristic; Dijkstra/A* earn their cost with varying edge weights (not modelled here: all cells cost 1).
- Real road routing: weighted graph, heuristic = straight-line distance (never longer than the road). Production routers add landmark/contraction-hierarchy preprocessing, since plain A* is still too slow at continental scale.
- A* trades memory for speed: it stores `best_g`/`parent`/`closed` for every touched cell.
