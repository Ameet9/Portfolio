"""PN-Counter: a state-based CRDT counter that supports increment AND decrement.

G-Counter  = {replica_id: count}; a replica only ever raises ITS OWN slot; merge = element-wise max.
PN-Counter = two G-Counters (P for increments, N for decrements); value = sum(P) - sum(N).
merge is commutative, associative and idempotent, so replicas converge no matter the order or repetition of merges.
"""
from __future__ import annotations

import random
import re
from typing import Mapping

MAX_REPLICAS = 1024
MAX_COUNT = 2**53
REPLICA_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")


def _check_slots(slots: Mapping[str, int]) -> dict[str, int]:
    if not isinstance(slots, Mapping) or len(slots) > MAX_REPLICAS:
        raise ValueError("bad counter state")
    out: dict[str, int] = {}
    for k, v in slots.items():
        if not isinstance(k, str) or not REPLICA_RE.match(k):
            raise ValueError("bad replica id")
        if not isinstance(v, int) or isinstance(v, bool) or v < 0 or v > MAX_COUNT:
            raise ValueError("counts must be non-negative integers")
        if v:                                   # canonical form: a zero slot and a missing slot mean the same, store neither
            out[k] = v
    return out


class GCounter:
    def __init__(self, replica_id: str, slots: Mapping[str, int] | None = None):
        if not REPLICA_RE.match(replica_id):
            raise ValueError("bad replica id")
        self.replica_id = replica_id
        self.slots: dict[str, int] = _check_slots(slots or {})

    def increment(self, n: int = 1) -> None:
        if not isinstance(n, int) or isinstance(n, bool) or n < 0:
            raise ValueError("increment must be a non-negative integer")   # a G-Counter must never shrink
        if n:
            self.slots[self.replica_id] = self.slots.get(self.replica_id, 0) + n

    def total(self) -> int:
        return sum(self.slots.values())

    def merge(self, other: "GCounter | Mapping[str, int]") -> None:
        theirs = other.slots if isinstance(other, GCounter) else _check_slots(other)
        for k, v in theirs.items():
            if v > self.slots.get(k, 0):
                self.slots[k] = v


class PNCounter:
    def __init__(self, replica_id: str, p: Mapping[str, int] | None = None, n: Mapping[str, int] | None = None):
        self.replica_id = replica_id
        self.P = GCounter(replica_id, p)
        self.N = GCounter(replica_id, n)

    def increment(self, n: int = 1) -> None:
        self.P.increment(n)

    def decrement(self, n: int = 1) -> None:
        self.N.increment(n)                                   # a decrement is an INCREMENT of the N counter

    @property
    def value(self) -> int:
        return self.P.total() - self.N.total()

    def merge(self, other: "PNCounter | Mapping[str, Mapping[str, int]]") -> None:
        if isinstance(other, PNCounter):
            p, n = other.P.slots, other.N.slots
        else:
            if not isinstance(other, Mapping) or set(other) != {"p", "n"}:
                raise ValueError("state must be {'p': {...}, 'n': {...}}")
            p, n = _check_slots(other["p"]), _check_slots(other["n"])
        self.P.merge(p)
        self.N.merge(n)

    def state(self) -> dict[str, dict[str, int]]:
        return {"p": dict(self.P.slots), "n": dict(self.N.slots)}

    def clone(self, replica_id: str | None = None) -> "PNCounter":
        return PNCounter(replica_id or self.replica_id, self.P.slots, self.N.slots)

    def __eq__(self, other: object) -> bool:
        return isinstance(other, PNCounter) and self.state() == other.state()


def simulate(replicas: int = 3, ops: int = 200, seed: int = 1) -> dict:
    """Partitioned replicas take random inc/dec; then heal with merges in a scrambled order; return the evidence."""
    rng = random.Random(seed)
    rs = [PNCounter(f"r{i}") for i in range(replicas)]
    truth = 0
    for _ in range(ops):
        r = rng.choice(rs)
        k = rng.randint(1, 5)
        if rng.random() < 0.6:
            r.increment(k); truth += k
        else:
            r.decrement(k); truth -= k
    before = [r.value for r in rs]
    order = [(i, (i + 1) % replicas) for i in range(replicas)] + [(i, (i - 1) % replicas) for i in range(replicas)]
    rng.shuffle(order)
    rounds = 0
    while len({tuple(sorted(r.state()["p"].items())) + tuple(sorted(r.state()["n"].items())) for r in rs}) > 1:
        for a, b in order:
            rs[b].merge(rs[a])
        rounds += 1
        if rounds > 10:
            raise RuntimeError("did not converge")
    return {"before_merge": before, "after_merge": [r.value for r in rs], "truth": truth, "rounds": rounds}
