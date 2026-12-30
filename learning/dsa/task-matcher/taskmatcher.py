"""TaskMatcher: maximum bipartite matching with Kuhn's augmenting paths.

Workers on the left, tasks on the right. `can_do[w]` lists the tasks worker w
may take. Kuhn: for each worker, try to find an augmenting path with a BFS,
re-assigning earlier workers if that frees a task. O(V * E).
The search is a BFS (no recursion), so a long chain cannot hit Python's recursion limit.
Also returns a minimum vertex cover (Konig's theorem) as a checkable proof.
"""
from __future__ import annotations


def _check(n_workers: int, n_tasks: int, can_do: list[list[int]]) -> None:
    if len(can_do) != n_workers:
        raise ValueError("can_do must have one list per worker")
    for w, ts in enumerate(can_do):
        for t in ts:
            if not 0 <= t < n_tasks:
                raise ValueError(f"worker {w}: task {t} out of range 0..{n_tasks - 1}")


def max_matching(n_workers: int, n_tasks: int, can_do: list[list[int]]) -> dict[int, int]:
    """Return {worker: task} of maximum size."""
    _check(n_workers, n_tasks, can_do)
    task_owner = [-1] * n_tasks
    worker_task = [-1] * n_workers

    def try_assign(root: int) -> bool:
        """BFS for an augmenting path from `root`; flip it if found."""
        reached_by: dict[int, int] = {}      # task -> worker that reached it
        queue = [root]
        for w in queue:                       # list grows while we iterate
            for t in can_do[w]:
                if t in reached_by:
                    continue
                reached_by[t] = w
                if task_owner[t] == -1:       # free task: flip the path back to root
                    while t != -1:
                        w = reached_by[t]
                        previous = worker_task[w]
                        task_owner[t], worker_task[w] = w, t
                        t = previous
                    return True
                queue.append(task_owner[t])   # try to move that worker elsewhere
        return False

    for w in range(n_workers):
        try_assign(w)
    return {w: t for t, w in enumerate(task_owner) if w != -1}


def min_vertex_cover(n_workers: int, n_tasks: int, can_do: list[list[int]],
                     matching: dict[int, int]) -> tuple[set[int], set[int]]:
    """Konig: from unmatched workers, walk alternating paths; cover =
    (workers NOT reached) + (tasks reached). Its size equals the matching size."""
    match_t = {t: w for w, t in matching.items()}
    reach_w = {w for w in range(n_workers) if w not in matching}
    reach_t: set[int] = set()
    frontier = list(reach_w)
    while frontier:
        w = frontier.pop()
        for t in can_do[w]:
            if t not in reach_t:
                reach_t.add(t)
                nxt = match_t.get(t)
                if nxt is not None and nxt not in reach_w:
                    reach_w.add(nxt)
                    frontier.append(nxt)
    return set(range(n_workers)) - reach_w, reach_t


def brute_force_size(n_workers: int, n_tasks: int, can_do: list[list[int]]) -> int:
    """Max matching by DP over a bitmask of used tasks (tiny inputs only)."""
    from functools import lru_cache

    @lru_cache(None)
    def go(w: int, used: int) -> int:
        if w == n_workers:
            return 0
        best = go(w + 1, used)
        for t in can_do[w]:
            if not used >> t & 1:
                best = max(best, 1 + go(w + 1, used | 1 << t))
        return best

    return go(0, 0)
