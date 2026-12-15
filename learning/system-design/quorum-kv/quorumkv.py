"""QuorumKV: a Dynamo-style leaderless key-value store simulated in one process, in VIRTUAL time.

Why virtual time instead of time.sleep: a write is acknowledged when W replicas have applied it, while the other N-W
replicas apply it LATER (their own latency). Reads in between can hit a replica that has not applied it yet. That is
where stale reads come from, and a discrete-event model reproduces it exactly and repeatably (and runs in milliseconds)
where real sleeps would be flaky. Times are in milliseconds.

Replicas for a key: the node at sha256(key) % nodes plus the next N-1 clockwise. Conflicts: last-write-wins by timestamp.
"""
from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass, field
from typing import Callable


class QuorumNotReached(Exception):
    """Raised loudly when fewer than W (or R) replicas can answer: rejecting beats pretending."""
    def __init__(self, kind: str, needed: int, alive: int, key: str) -> None:
        super().__init__(f"{kind} quorum not reached for {key!r}: need {needed}, only {alive} replicas alive")
        self.kind, self.needed, self.alive = kind, needed, alive


@dataclass
class Node:
    id: int
    base_ms: float = 5.0                  # fixed network + disk cost
    jitter_ms: float = 3.0                # mean of the exponential tail added on top
    alive: bool = True
    store: dict[str, tuple[float, str]] = field(default_factory=dict)          # key -> (timestamp, value)
    pending: list[tuple[float, str, float, str]] = field(default_factory=list)  # (apply_at, key, ts, value)

    def latency(self, rng: random.Random) -> float:
        return self.base_ms + rng.expovariate(1 / self.jitter_ms) if self.jitter_ms > 0 else self.base_ms

    def apply_due(self, now: float) -> None:
        """Apply every replicated write whose arrival time has passed. Last-write-wins on timestamp (ties: keep existing)."""
        due = [p for p in self.pending if p[0] <= now]
        if not due:
            return
        self.pending = [p for p in self.pending if p[0] > now]
        for _, key, ts, value in sorted(due):
            cur = self.store.get(key)
            if cur is None or ts > cur[0]:
                self.store[key] = (ts, value)


@dataclass(frozen=True)
class WriteResult:
    key: str
    timestamp: float
    latency_ms: float                     # time until the W-th ack
    acked_by: tuple[int, ...]


@dataclass(frozen=True)
class ReadResult:
    key: str
    value: str | None
    timestamp: float | None
    latency_ms: float
    responders: tuple[int, ...]
    repaired: tuple[int, ...] = ()


class Cluster:
    def __init__(self, nodes: int = 5, seed: int = 0, node_params: list[dict] | None = None, read_repair: bool = False) -> None:
        self.rng = random.Random(seed)
        self.nodes = [Node(i, **(node_params[i] if node_params else {})) for i in range(nodes)]
        self.now = 0.0
        self.read_repair = read_repair
        self._last_ts = 0.0

    # ---- topology ----
    def replicas(self, key: str, n: int) -> list[Node]:
        if not 1 <= n <= len(self.nodes):
            raise ValueError(f"N must be between 1 and {len(self.nodes)}")
        start = int.from_bytes(hashlib.sha256(key.encode()).digest()[:8], "big") % len(self.nodes)
        return [self.nodes[(start + i) % len(self.nodes)] for i in range(n)]

    def kill(self, *ids: int) -> None:
        for i in ids: self.nodes[i].alive = False

    def revive(self, *ids: int) -> None:
        for i in ids: self.nodes[i].alive = True

    def advance(self, ms: float) -> None:
        if ms < 0:
            raise ValueError("time only moves forward")
        self.now += ms

    @staticmethod
    def _check(n: int, q: int, kind: str) -> None:
        if not 1 <= q <= n:
            raise ValueError(f"{kind} must be between 1 and N={n}")

    # ---- write path ----
    def put(self, key: str, value: str, n: int, w: int, clock_skew_ms: float = 0.0) -> WriteResult:
        """Send to all N replicas; succeed once W have applied it. The rest apply later, in the background.
        `clock_skew_ms` shifts THIS coordinator's timestamp, to demonstrate last-write-wins' weakness."""
        self._check(n, w, "W")
        targets = self.replicas(key, n)
        ts = max(self.now + clock_skew_ms, 0.0)
        if clock_skew_ms == 0.0:
            ts = self._last_ts = max(ts, self._last_ts + 1e-6)          # a well-behaved coordinator never reuses a timestamp
        acks = []
        for node in targets:
            if node.alive:
                at = self.now + node.latency(self.rng)
                node.pending.append((at, key, ts, value))              # the write WILL land, even if the client gave up
                acks.append((at, node.id))
        acks.sort()
        if len(acks) < w:
            # Fail loudly. Note the alive replicas still received the write: a failed write can become visible later.
            self.now += max((a for a, _ in acks), default=self.now) - self.now
            raise QuorumNotReached("write", w, len(acks), key)
        done_at = acks[w - 1][0]
        result = WriteResult(key, ts, done_at - self.now, tuple(i for _, i in acks[:w]))
        self.now = done_at
        return result

    # ---- read path ----
    def get(self, key: str, n: int, r: int) -> ReadResult:
        """Ask all N replicas, take the first R answers, return the value with the highest timestamp (last-write-wins)."""
        self._check(n, r, "R")
        targets = self.replicas(key, n)
        replies = sorted(((self.now + node.latency(self.rng), node.id, node) for node in targets if node.alive),
                         key=lambda t: (t[0], t[1]))
        if len(replies) < r:
            raise QuorumNotReached("read", r, len(replies), key)
        first = replies[:r]
        seen = []
        for at, _, node in first:
            node.apply_due(at)                                          # it has applied everything that arrived before it answered
            seen.append((node, node.store.get(key)))
        done_at = first[-1][0]
        best = max((v for _, v in seen if v is not None), default=None)
        repaired: list[int] = []
        if self.read_repair and best is not None:
            for node, v in seen:
                if v is None or v[0] < best[0]:
                    node.pending.append((done_at + node.latency(self.rng), key, best[0], best[1]))
                    repaired.append(node.id)
        res = ReadResult(key, best[1] if best else None, best[0] if best else None, done_at - self.now,
                         tuple(node.id for _, _, node in first), tuple(repaired))
        self.now = done_at
        return res
