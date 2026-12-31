# ConflictMap — bipartite check (BFS, DFS, Union-Find)

Can conflicting items (exams, people…) be split into two groups? Three independent checks must agree: BFS colouring, iterative DFS colouring, and Union-Find with 'opposite' shadow nodes (`union(u, opp(v))`; a node ending up in the same set as its own opposite means an odd cycle). Every component is checked, not just the first; self-loops are never bipartite; unknown nodes in an edge raise `ValueError`.

## Verified
`python -m pytest -q` — 161 tests incl. 150 random graphs compared with exhaustive 2-colouring, a 50 000-node path (iterative, no recursion limit), a colouring validator. Mutation check: 15 mutants, 12 caught; the 3 survivors are equivalent (each of the two symmetric Union-Find checks alone suffices; path compression only affects speed).

## NOT verified
- Unweighted undirected graphs only; edge multiplicity is ignored.
- Union-Find speed was not benchmarked, and no bipartition *sizes* or minimum-vertex-removal variants are provided.
