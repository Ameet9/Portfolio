# CircuitScout — find circular dependencies (Tarjan SCC)

```
python circuitscout.py <folder | graph.json> [--json]      # exit 1 if a cycle exists, 0 if none, 2 on bad input
```
Scans `.py` (via `ast`, resolving absolute and relative imports, `from pkg import module`) and `.ts/.tsx/.js/.jsx/.mjs/.vue`
(relative imports, re-exports, `require`, extensionless and `index` resolution), skipping `node_modules`, `.git`, `dist`, venvs.
A JSON file `{"a": ["b"], ...}` works too.

## Algorithm
A circular group is a strongly connected component of size > 1, or a module importing itself. Tarjan finds all of them in
**O(V+E)** in one DFS. It is written **iteratively** with an explicit stack: the usual recursive version raises `RecursionError`
on long import chains (test: a 50,000-module ring). For each group the CLI prints one concrete shortest cycle
(`a -> b -> c -> a`) found by BFS inside the component.

## Measured (`python bench.py`, random graphs with 2 edges per node)
| modules | Tarjan | brute-force (every pair reachable both ways) |
|---|---|---|
| 300 | 1.1 ms | 31 ms (29×) |
| 1,000 | 3.6 ms | 296 ms (81×) |
| 3,000 | 14 ms | skipped (quadratic) |
| 200,000 | 1.9 s | – |
Results are identical to the brute force in the cases both ran.

## Verification
- 91 pytest tests pass: 40 random graphs vs the brute-force oracle, 40 random graphs checking each printed cycle is a real closed path, deep chain, scanners on temp directories, CLI exit codes.
- Mutation checks, each caught: no on-stack check, no low-link propagation, ignoring self-loops, wrong relative-import level, no edge dedupe, wrong SCC root test.
- A bug found by a test on my own tightened assertion: `from . import a` inside `pkg/__init__.py` was recorded as `pkg → pkg` (a false self-cycle). Fixed.
- Limits: dynamic imports (`importlib`, `import()` with variables), TypeScript path aliases, `type`-only imports (counted as real), and Python imports inside `if TYPE_CHECKING:` (counted as real) are not distinguished.
