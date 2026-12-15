"""An in-process MODEL of Kafka's log + consumer-group semantics (not Kafka itself).

Models: partitioned append-only logs with offsets and retention-by-default (reading never deletes),
Kafka's real default key partitioner (murmur2), consumer groups with generations, three assignors
(range, round-robin, sticky), committed offsets, at-least-once redelivery, stale-generation commit
rejection, lag, and independent groups (fan-out).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


def murmur2(data: bytes) -> int:
    """Port of org.apache.kafka.common.utils.Utils.murmur2 (signed 32-bit result)."""
    M, MASK = 0x5BD1E995, 0xFFFFFFFF
    n = len(data)
    h = (0x9747B28C ^ n) & MASK
    for i in range(n // 4):
        k = int.from_bytes(data[i * 4:i * 4 + 4], "little")
        k = (k * M) & MASK
        k ^= k >> 24
        k = (k * M) & MASK
        h = ((h * M) & MASK) ^ k
    tail = n & ~3
    rem = n % 4
    if rem == 3:
        h ^= data[tail + 2] << 16
    if rem >= 2:
        h ^= data[tail + 1] << 8
    if rem >= 1:
        h ^= data[tail]
        h = (h * M) & MASK
    h ^= h >> 13
    h = (h * M) & MASK
    h ^= h >> 15
    return h - (1 << 32) if h >= 1 << 31 else h


def partition_for(key: str, partitions: int) -> int:
    """Kafka default: toPositive(murmur2(key)) % partitions. Same key -> same partition, always."""
    return (murmur2(key.encode()) & 0x7FFFFFFF) % partitions


@dataclass(frozen=True)
class Record:
    partition: int
    offset: int
    key: str
    value: object


class Topic:
    def __init__(self, name: str, partitions: int) -> None:
        if partitions < 1:
            raise ValueError("a topic needs at least 1 partition")
        self.name = name
        self.logs: list[list[Record]] = [[] for _ in range(partitions)]

    @property
    def partitions(self) -> int:
        return len(self.logs)

    def append(self, key: str, value: object) -> Record:
        p = partition_for(key, self.partitions)
        rec = Record(p, len(self.logs[p]), key, value)
        self.logs[p].append(rec)                      # append-only; consumers never remove anything
        return rec

    def end_offset(self, p: int) -> int:
        return len(self.logs[p])


class CommitFailed(Exception):
    """The member's generation is stale: it was rebalanced away (a 'zombie')."""


@dataclass
class Rebalance:
    generation: int
    assignment: dict[str, list[int]]
    moved: int                  # partitions whose owner changed
    stopped: int                # partitions that stopped being consumed during the rebalance
    reason: str


def assign(strategy: str, members: list[str], partitions: int, current: dict[str, list[int]]) -> dict[str, list[int]]:
    ms = sorted(members)
    out: dict[str, list[int]] = {m: [] for m in ms}
    if not ms:
        return out
    if strategy == "range":                          # contiguous chunks, first members get the remainder
        per, extra = divmod(partitions, len(ms))
        p = 0
        for i, m in enumerate(ms):
            take = per + (1 if i < extra else 0)
            out[m] = list(range(p, p + take)); p += take
    elif strategy == "roundrobin":
        for p in range(partitions):
            out[ms[p % len(ms)]].append(p)
    elif strategy == "sticky":                       # keep what members already own; move only what must move
        cap_hi = -(-partitions // len(ms))           # ceil
        cap_lo = partitions // len(ms)
        free = set(range(partitions))
        for m in ms:
            keep = [p for p in sorted(current.get(m, [])) if p in free][:cap_hi]
            out[m] = keep
            free -= set(keep)
        for m in sorted(ms, key=lambda x: len(out[x])):          # fill the emptiest first
            while len(out[m]) < cap_lo and free:
                out[m].append(min(free)); free.discard(min(free))
        for p in sorted(free):                                    # leftovers (remainder) to the least loaded
            m = min(ms, key=lambda x: (len(out[x]), x))
            out[m].append(p)
        out = {m: sorted(v) for m, v in out.items()}
    else:
        raise ValueError(f"unknown strategy {strategy!r}")
    return out


class Group:
    def __init__(self, topic: Topic, name: str, strategy: str = "range", cooperative: bool = False,
                 auto_offset_reset: str = "earliest") -> None:
        if auto_offset_reset not in ("earliest", "latest"):
            raise ValueError("auto_offset_reset must be earliest or latest")
        self.topic, self.name, self.strategy, self.cooperative = topic, name, strategy, cooperative
        self.reset = auto_offset_reset
        self.generation = 0
        self.members: dict[str, "Consumer"] = {}
        self.committed: dict[int, int] = {}
        self.history: list[Rebalance] = []

    def start_offset(self, p: int) -> int:
        if p in self.committed:
            return self.committed[p]
        return 0 if self.reset == "earliest" else self.topic.end_offset(p)

    def lag(self) -> dict[int, int]:
        return {p: self.topic.end_offset(p) - self.start_offset(p) for p in range(self.topic.partitions)}

    def _rebalance(self, reason: str) -> Rebalance:
        old = {m: list(c.assigned) for m, c in self.members.items()}
        new = assign(self.strategy, list(self.members), self.topic.partitions, old)
        owner_old = {p: m for m, ps in old.items() for p in ps}
        owner_new = {p: m for m, ps in new.items() for p in ps}
        moved = sum(1 for p, m in owner_new.items() if owner_old.get(p) != m)
        # eager: everyone revokes everything first (stop-the-world); cooperative: only moved partitions pause
        stopped = moved if self.cooperative else self.topic.partitions
        self.generation += 1
        for m, c in self.members.items():
            c._on_assign(new[m], self.generation)
        rb = Rebalance(self.generation, new, moved, stopped, reason)
        self.history.append(rb)
        return rb

    def join(self, member_id: str) -> "Consumer":
        if member_id in self.members:
            raise ValueError(f"{member_id} already in group")
        c = Consumer(self, member_id)
        self.members[member_id] = c
        self._rebalance(f"{member_id} joined")
        return c

    def leave(self, member_id: str) -> Rebalance:
        """Graceful leave or crash detected after the session timeout: either way, uncommitted progress is lost."""
        self.members.pop(member_id)
        return self._rebalance(f"{member_id} left")


class Consumer:
    def __init__(self, group: Group, member_id: str) -> None:
        self.group, self.id = group, member_id
        self.assigned: list[int] = []
        self.generation = 0
        self.position: dict[int, int] = {}

    def _on_assign(self, partitions: list[int], generation: int) -> None:
        keep = {p: self.position[p] for p in partitions if p in self.position and p in self.assigned}
        self.assigned, self.generation = list(partitions), generation
        # newly owned partitions resume from the group's COMMITTED offset, not from where a previous owner got to
        self.position = {p: keep.get(p, self.group.start_offset(p)) for p in partitions}

    def poll(self, max_records: int = 10) -> list[Record]:
        out: list[Record] = []
        for p in self.assigned:
            log = self.group.topic.logs[p]
            while self.position[p] < len(log) and len(out) < max_records:
                out.append(log[self.position[p]])
                self.position[p] += 1
        return out

    def commit(self) -> None:
        if self.id not in self.group.members or self.generation != self.group.generation:
            raise CommitFailed(f"{self.id}: generation {self.generation} is stale (group is at {self.group.generation})")
        for p, pos in self.position.items():
            self.group.committed[p] = pos
