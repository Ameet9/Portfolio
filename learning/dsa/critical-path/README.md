# CriticalPath — project scheduling by longest path in a DAG

Kahn's algorithm gives a topological order (or a `CycleError` naming the stuck tasks); a forward pass computes earliest start/finish, a backward pass latest start/finish, and `slack = latest_start − earliest_start`. Zero-slack tasks form the critical path. `gantt` prints a text chart (`#` critical, `=` has slack). Unknown dependencies, negative durations and self-dependencies are rejected. O(V+E).

## Verified
`python -m pytest -q` — 164 tests: a diamond (longer branch critical, shorter has slack 4), hand-checked ES/EF/LS/LF, zero-duration milestones, duplicate dependencies, 150 random DAGs checked against an exhaustive longest-path oracle plus invariants (slack ≥ 0, dependencies finish before dependents start, the returned critical path sums to the project length). Mutation check: 20 mutants, 19 caught; the survivor (de-duplicating repeated dependencies) is equivalent because indegree and decrements stay consistent.

## NOT verified
- Durations are fixed integers: no resource constraints, calendars, PERT three-point estimates or incremental recomputation after a duration change (a full O(V+E) recompute is used).
- `critical_path` returns one chain when several critical chains tie (alphabetical tie-break).
