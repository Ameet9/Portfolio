# NetLay: cheapest network layout with Prim's algorithm

Connects every site (office, datacenter, switch) with the cheapest set of links, a **minimum spanning tree**. Two Prim's implementations (heap for sparse graphs, array for dense ones) plus Kruskal as an independent oracle. Pure Python.

```bash
python bench.py           # heap vs dense Prim across graph shapes
python -m pytest -q       # 11 tests
```

## Idea (`netlay.py`)
- Grow one tree from node 0. Always take the cheapest edge that leaves the tree (the **cut property**: the cheapest edge across any cut belongs to some MST).
- **Heap version:** a priority queue of candidate edges, O((V+E) log V). Entries made stale by a cheaper route are skipped when popped (lazy deletion), which is simpler than a decrease-key heap.
- **Dense version:** keep `best[v]`, the cheapest edge into the tree for each outside node, and scan for the minimum, O(V^2), with no heap overhead.
- A graph with more than one component has no spanning tree, so both raise `Disconnected` rather than return a partial answer.

## Measured (pure Python, one laptop, single runs)
| nodes | edges | heap | dense |
|---|---|---|---|
| 2,000 | 6,000 | 0.022 s | 0.81 s |
| 2,000 | 200,000 | 0.99 s | 0.92 s |
| 2,000 | 1,900,000 | 28.2 s | 3.1 s |
| 6,000 | 18,000 | 0.054 s | not run (V^2 matrix) |

Sparse: heap wins by about 35x. Around 200k edges they tie. Near-complete: dense wins by about 9x. The 28 s heap figure is larger than I expected; I did not profile it, so I will not claim why beyond "millions of tuple pushes in pure Python". Treat the crossover point as specific to this machine and implementation.

## Tests
Known graph, sizes 0/1/2, disconnected graphs, self-loops and parallel edges, **300 random graphs where heap Prim, dense Prim and Kruskal must agree on cost and both trees must be valid spanning trees**, float/zero/negative costs, invalid input. **Mutation check:** treating all edge costs as equal fails 5 tests.

## Limits
- Undirected graphs only. For directed "cheapest arborescence" you need Chu-Liu/Edmonds.
- An MST minimises total cost, not the cost of paths between two sites: for that use shortest paths (see `net-guard`, `floyd-warshall`).
- Ties: several MSTs can exist. Tests compare cost, not edge sets.

## Interview answers
- **Prim vs Kruskal:** Prim grows one tree and suits dense graphs or adjacency structures; Kruskal sorts edges and uses union-find, suiting sparse edge lists.
- **Why does greedy work?** Cut property.
- **Prim vs Dijkstra:** same shape, but Dijkstra keys the heap by distance from the source, Prim by the single edge cost.
