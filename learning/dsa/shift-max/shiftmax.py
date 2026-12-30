"""ShiftMax: weighted interval scheduling (max-value set of non-overlapping jobs).

Sort by end time; p[i] = rightmost job that ends <= start of job i (binary
search); best[i] = max(best[i-1], weight[i] + best[p[i]]). O(n log n).
Touching jobs (end == start) do NOT overlap.
"""
from __future__ import annotations

from bisect import bisect_right
from dataclasses import dataclass
from itertools import combinations


@dataclass(frozen=True)
class Job:
    start: float
    end: float
    weight: float
    name: str = ""


def _validate(jobs: list[Job]) -> None:
    for j in jobs:
        if not j.end > j.start:
            raise ValueError(f"job {j.name or j}: end must be after start")
        if j.weight < 0:
            raise ValueError(f"job {j.name or j}: weight must be >= 0")


def schedule(jobs: list[Job]) -> tuple[float, list[Job]]:
    """Return (best total weight, chosen jobs in time order)."""
    _validate(jobs)
    js = sorted(jobs, key=lambda j: (j.end, j.start))
    ends = [j.end for j in js]
    n = len(js)
    # p[i]: number of jobs (in sorted order) that finish <= js[i].start
    p = [bisect_right(ends, js[i].start, 0, i) for i in range(n)]
    best = [0.0] * (n + 1)
    take = [False] * (n + 1)
    for i in range(1, n + 1):
        with_it = js[i - 1].weight + best[p[i - 1]]
        if with_it > best[i - 1]:
            best[i], take[i] = with_it, True
        else:
            best[i] = best[i - 1]
    chosen, i = [], n
    while i > 0:
        if take[i]:
            chosen.append(js[i - 1])
            i = p[i - 1]
        else:
            i -= 1
    chosen.reverse()
    return best[n], chosen


def greedy_earliest_finish(jobs: list[Job]) -> tuple[float, list[Job]]:
    """The classic UNWEIGHTED greedy. Kept to show it is wrong for weights."""
    out, last = [], float("-inf")
    for j in sorted(jobs, key=lambda j: j.end):
        if j.start >= last:
            out.append(j)
            last = j.end
    return sum(j.weight for j in out), out


def brute_force(jobs: list[Job]) -> float:
    """Try every subset (n <= ~16). Oracle for tests."""
    best = 0.0
    for r in range(len(jobs) + 1):
        for sub in combinations(jobs, r):
            ordered = sorted(sub, key=lambda j: j.start)
            if all(a.end <= b.start for a, b in zip(ordered, ordered[1:])):
                best = max(best, sum(j.weight for j in sub))
    return best
