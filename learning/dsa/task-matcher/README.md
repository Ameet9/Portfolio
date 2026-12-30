# TaskMatcher: assigning workers to tasks with Kuhn's algorithm

Finds the largest set of worker-to-task assignments where each worker gets at most one task, each task goes to at most one worker, and a worker only takes tasks they can do. That is **maximum bipartite matching**, solved with Kuhn's augmenting paths. It also returns a minimum vertex cover as a checkable proof that the answer cannot be bigger.

```bash
python bench.py           # greedy vs Kuhn on random graphs
python -m pytest -q       # 7 tests
```

## Idea (`taskmatcher.py`)
- Take workers one at a time. If one of their tasks is free, assign it.
- If every task is taken, ask whether the current owner could move to a different task (and so on). That chain is an **augmenting path**. Flipping it along the path adds one assignment and never removes one.
- I search with a BFS rather than the usual recursive DFS: same algorithm, no recursion limit, and the path-flip is a short loop. A test with a 3,000-link chain passes.
- **Konig's theorem** says the maximum matching size equals the minimum vertex cover size in a bipartite graph. `min_vertex_cover` builds a cover; the tests check it really covers every edge and has the same size as the matching. That proves optimality without trusting the matcher.

## Measured (pure Python, random graphs with `deg` options per worker, single runs)
| n workers = n tasks | options each | greedy | Kuhn | Kuhn time |
|---|---|---|---|---|
| 500 | 3 | 396 | 464 | 0.015 s |
| 2,000 | 3 | 1,641 | 1,877 | 0.20 s |
| 2,000 | 8 | 1,846 | 2,000 | 0.019 s |
| 5,000 | 4 | 4,298 | 4,898 | 0.81 s |

Greedy ("take the first free task") leaves roughly 6 to 15 percent of the possible assignments on the table here. Kuhn is O(V*E) in the worst case; on these sparse random graphs it is fast, but I did not test adversarial inputs, so no worst-case claim is measured.

## Tests
Empty graphs, the reassignment case greedy gets wrong, more workers than tasks, a 3,000-long chain, **500 random graphs checked against an exhaustive bitmask DP for size plus the Konig cover check**, duplicate edges, invalid input. **Mutation check:** removing the "move the current owner" step (making it greedy) fails 2 tests.

## Limits
- Unweighted. If assignments have costs, use the Hungarian algorithm / min-cost flow.
- For big graphs, Hopcroft-Karp is O(E sqrt(V)) and is the better choice; Kuhn is the simpler one to write in an interview.

## Interview answers
- **Why does an augmenting path always grow the matching?** It starts and ends at unmatched vertices, so it has one more non-matching edge than matching edges; flipping them gains one.
- **When is the matching maximum?** Exactly when no augmenting path exists (Berge's theorem).
- **Relation to max-flow:** matching is max-flow on a unit-capacity network; see `flow-max`.
