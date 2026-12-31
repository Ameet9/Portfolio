"""Critical Path Method: longest path in a task DAG via topological order, forward and backward passes."""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass


class CycleError(ValueError):
    pass


@dataclass(frozen=True)
class TaskResult:
    name: str
    duration: int
    earliest_start: int
    earliest_finish: int
    latest_start: int
    latest_finish: int

    @property
    def slack(self) -> int:
        return self.latest_start - self.earliest_start

    @property
    def critical(self) -> bool:
        return self.slack == 0


def topological_order(deps: dict[str, list[str]]) -> list[str]:
    """Kahn's algorithm. `deps[t]` = tasks that must finish before t. Raises CycleError if impossible."""
    indeg = {t: 0 for t in deps}
    dependents: dict[str, list[str]] = {t: [] for t in deps}
    for t, ds in deps.items():
        for d in dict.fromkeys(ds):  # duplicate dependency entries count once
            dependents[d].append(t)
            indeg[t] += 1
    queue = deque(sorted(t for t, n in indeg.items() if n == 0))
    order: list[str] = []
    while queue:
        t = queue.popleft()
        order.append(t)
        for nxt in sorted(dependents[t]):
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                queue.append(nxt)
    if len(order) != len(deps):
        stuck = sorted(set(deps) - set(order))
        raise CycleError(f"dependency cycle involving: {', '.join(stuck)}")
    return order


def schedule(durations: dict[str, int], deps: dict[str, list[str]] | None = None) -> tuple[int, dict[str, TaskResult]]:
    deps = {t: list((deps or {}).get(t, [])) for t in durations}
    for t, d in durations.items():
        if d < 0:
            raise ValueError(f"task {t!r} has negative duration")
    for t, ds in deps.items():
        for d in ds:
            if d not in durations:
                raise ValueError(f"task {t!r} depends on unknown task {d!r}")
            if d == t:
                raise CycleError(f"task {t!r} depends on itself")
    order = topological_order(deps)
    es: dict[str, int] = {}
    ef: dict[str, int] = {}
    for t in order:  # forward pass: earliest start = latest earliest-finish among dependencies
        es[t] = max((ef[d] for d in deps[t]), default=0)
        ef[t] = es[t] + durations[t]
    total = max(ef.values(), default=0)
    dependents: dict[str, list[str]] = {t: [] for t in durations}
    for t, ds in deps.items():
        for d in set(ds):
            dependents[d].append(t)
    ls: dict[str, int] = {}
    lf: dict[str, int] = {}
    for t in reversed(order):  # backward pass: latest finish = earliest latest-start among dependents
        lf[t] = min((ls[n] for n in dependents[t]), default=total)
        ls[t] = lf[t] - durations[t]
    return total, {t: TaskResult(t, durations[t], es[t], ef[t], ls[t], lf[t]) for t in order}


def critical_path(durations: dict[str, int], deps: dict[str, list[str]] | None = None) -> list[str]:
    """One chain of zero-slack tasks from a start to the finish (ties broken alphabetically)."""
    total, res = schedule(durations, deps)
    if not res:
        return []
    full = {t: list((deps or {}).get(t, [])) for t in durations}
    crit = {t for t, r in res.items() if r.critical}
    cur = min((t for t in crit if not full[t]), default=None)
    if cur is None:  # zero-duration quirks: fall back to the earliest critical task
        cur = min(crit, key=lambda t: (res[t].earliest_start, t))
    path = [cur]
    while res[cur].earliest_finish < total or any(res[n].earliest_start == res[cur].earliest_finish and n in crit and cur in full[n] for n in crit):
        nxt = sorted(n for n in crit if cur in full[n] and res[n].earliest_start == res[cur].earliest_finish)
        if not nxt:
            break
        cur = nxt[0]
        path.append(cur)
    return path


def brute_force_longest(durations: dict[str, int], deps: dict[str, list[str]] | None = None) -> int:
    """Oracle: longest weighted path by DFS over all paths (exponential; tiny graphs only)."""
    deps = {t: list((deps or {}).get(t, [])) for t in durations}
    dependents: dict[str, list[str]] = {t: [] for t in durations}
    for t, ds in deps.items():
        for d in set(ds):
            dependents[d].append(t)

    def go(t: str) -> int:
        return durations[t] + max((go(n) for n in dependents[t]), default=0)

    return max((go(t) for t in durations if not deps[t]), default=0)


def gantt(total: int, res: dict[str, TaskResult]) -> str:
    lines = [f"project length: {total}"]
    for r in sorted(res.values(), key=lambda r: (r.earliest_start, r.name)):
        bar = " " * r.earliest_start + ("#" if r.critical else "=") * max(r.duration, 0)
        lines.append(f"{r.name:<8} ES={r.earliest_start:<3} EF={r.earliest_finish:<3} LS={r.latest_start:<3} LF={r.latest_finish:<3} slack={r.slack:<3} {'*' if r.critical else ' '} |{bar}")
    return "\n".join(lines)
