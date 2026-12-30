"""CausalKV core: vector clocks and sibling versions (Dynamo-style conflict detection).

A vector clock is {node_id: counter}; a missing node counts as 0.
compare(a, b) -> BEFORE | AFTER | EQUAL | CONCURRENT.
A Store keeps, per key, a set of *sibling* versions: every version that no other version has
causally overtaken. A write that dominates the siblings replaces them; a concurrent write
becomes one more sibling instead of silently overwriting.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from enum import Enum
from typing import Any, Iterable

MAX_CLOCK_ENTRIES = 32
MAX_VALUE_BYTES = 10_000
MAX_SIBLINGS = 20
_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,32}$")
_KEY = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")

Clock = dict[str, int]


class Order(str, Enum):
    BEFORE = "BEFORE"
    AFTER = "AFTER"
    EQUAL = "EQUAL"
    CONCURRENT = "CONCURRENT"


class InvalidInput(ValueError):
    pass


def validate_clock(clock: object) -> Clock:
    if clock is None:
        return {}
    if not isinstance(clock, dict) or len(clock) > MAX_CLOCK_ENTRIES:
        raise InvalidInput("clock must be an object with at most %d entries" % MAX_CLOCK_ENTRIES)
    out: Clock = {}
    for k, v in clock.items():
        if not isinstance(k, str) or not _NAME.match(k):
            raise InvalidInput(f"bad node id {k!r}")
        if isinstance(v, bool) or not isinstance(v, int) or v < 0 or v > 2**53:
            raise InvalidInput(f"bad counter for {k!r}")
        if v:
            out[k] = v          # zero entries carry no information; drop them so equal clocks compare equal
    return out


def validate_key(key: object) -> str:
    if not isinstance(key, str) or not _KEY.match(key):
        raise InvalidInput("key must be 1-128 chars of letters, digits, _ . : -")
    return key


def validate_value(value: object) -> Any:
    try:
        size = len(json.dumps(value))
    except (TypeError, ValueError):
        raise InvalidInput("value must be JSON-serialisable")
    if size > MAX_VALUE_BYTES:
        raise InvalidInput("value too large")
    return value


def compare(a: Clock, b: Clock) -> Order:
    a_ahead = b_ahead = False
    for n in set(a) | set(b):
        x, y = a.get(n, 0), b.get(n, 0)
        if x > y:
            a_ahead = True
        elif y > x:
            b_ahead = True
        if a_ahead and b_ahead:
            return Order.CONCURRENT
    if a_ahead:
        return Order.AFTER
    if b_ahead:
        return Order.BEFORE
    return Order.EQUAL


def merge(*clocks: Clock) -> Clock:
    """Element-wise maximum: the smallest clock that dominates (or equals) every input."""
    out: Clock = {}
    for c in clocks:
        for n, v in c.items():
            if v > out.get(n, 0):
                out[n] = v
    return out


@dataclass(frozen=True)
class Version:
    value: Any
    clock: tuple[tuple[str, int], ...]   # frozen, sorted form so versions are hashable

    @staticmethod
    def of(value: Any, clock: Clock) -> "Version":
        # canonical form: zero entries carry no information, so {a:1, c:0} and {a:1} are the same clock
        return Version(value, tuple(sorted((n, c) for n, c in clock.items() if c)))

    @property
    def vc(self) -> Clock:
        return dict(self.clock)

    def to_json(self) -> dict:
        return {"value": self.value, "clock": self.vc}


def reduce_versions(versions: Iterable[Version]) -> list[Version]:
    """Keep only versions no other version strictly dominates.
    Versions with identical clocks describe the same causal history, so they should carry the same value;
    if a faulty peer sends different values for one clock we keep the larger JSON encoding, a deterministic
    tie-break that keeps this function idempotent, commutative and associative (so replicas converge
    whatever order messages arrive in)."""
    by_clock: dict[tuple, Version] = {}
    for v in versions:
        cur = by_clock.get(v.clock)
        if cur is None or json.dumps(v.value, sort_keys=True) > json.dumps(cur.value, sort_keys=True):
            by_clock[v.clock] = v
    items = list(by_clock.values())
    keep = [v for v in items if not any(compare(v.vc, o.vc) == Order.BEFORE for o in items)]
    keep.sort(key=lambda v: (v.clock, json.dumps(v.value, sort_keys=True)))
    return keep


class Store:
    """One replica."""

    def __init__(self, node_id: str) -> None:
        if not _NAME.match(node_id):
            raise InvalidInput("bad node id")
        self.node_id = node_id
        self.data: dict[str, list[Version]] = {}

    def put(self, key: str, value: Any, context: Clock | None = None) -> Clock:
        """Write `value`, declaring (via `context`, the clock from a previous read) which versions
        this write has seen. Our own counter is bumped past anything we have ever stored, so two
        writes through this node are never mistaken for one."""
        key, value, ctx = validate_key(key), validate_value(value), validate_clock(context)
        existing = self.data.get(key, [])
        highest_own = max([v.vc.get(self.node_id, 0) for v in existing] + [ctx.get(self.node_id, 0)])
        clock = dict(ctx)
        clock[self.node_id] = highest_own + 1
        if len(clock) > MAX_CLOCK_ENTRIES:
            raise InvalidInput("clock would exceed the entry limit")
        self.data[key] = self._bounded(reduce_versions([*existing, Version.of(value, clock)]))
        return clock

    def get(self, key: str) -> tuple[list[Version], Clock]:
        """Siblings plus the *context* a client should send back with its next write."""
        versions = list(self.data.get(validate_key(key), []))
        return versions, merge(*[v.vc for v in versions])

    def receive(self, key: str, versions: Iterable[Version]) -> None:
        """Merge versions replicated from a peer."""
        key = validate_key(key)
        incoming = []
        for v in versions:
            validate_value(v.value)
            validate_clock(v.vc)
            incoming.append(v)
        self.data[key] = self._bounded(reduce_versions([*self.data.get(key, []), *incoming]))

    @staticmethod
    def _bounded(versions: list[Version]) -> list[Version]:
        if len(versions) > MAX_SIBLINGS:
            raise InvalidInput("too many concurrent siblings; resolve them first")
        return versions

    def snapshot(self) -> dict[str, list[Version]]:
        return {k: list(v) for k, v in self.data.items()}


def union_carts(versions: list[Version]) -> list:
    """Example application-level resolver: a shopping cart is the union of all siblings."""
    seen: list = []
    for v in versions:
        for item in v.value:
            if item not in seen:
                seen.append(item)
    return sorted(seen)
