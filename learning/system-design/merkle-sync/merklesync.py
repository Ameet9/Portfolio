"""MerkleSync: anti-entropy between two replicas using a Merkle tree over hash buckets.

1. keys -> bucket by stable digest (md5(key) % n_buckets; n_buckets is a power of two so the tree is perfect)
2. bucket hash = sha256 over sorted "key\\x00value" records (length-prefixed so ("ab","c") != ("a","bc"))
3. tree: parent = sha256(left || right) up to a single root
4. diff: descend only into children whose hashes differ; at a leaf, compare the bucket's keys

`Meter` counts the work (node-hash comparisons, key comparisons) so the saving over a naive full diff is measurable.
Values must be JSON-serialisable (they are hashed via canonical JSON: sorted keys, no spaces).
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from typing import Any, Mapping


def _sha(b: bytes) -> bytes:
    return hashlib.sha256(b).digest()


def bucket_of(key: str, n_buckets: int) -> int:
    return int(hashlib.md5(key.encode()).hexdigest(), 16) % n_buckets


def _record(key: str, value: Any) -> bytes:
    k = key.encode()
    v = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
    return len(k).to_bytes(4, "big") + k + len(v).to_bytes(4, "big") + v


def bucket_hash(items: Mapping[str, Any], keys: list[str]) -> bytes:
    return _sha(b"".join(_record(k, items[k]) for k in sorted(keys)))     # empty bucket -> sha256(b"") (a fixed, comparable value)


class MerkleTree:
    def __init__(self, data: Mapping[str, Any], n_buckets: int = 64) -> None:
        if n_buckets < 1 or n_buckets & (n_buckets - 1):
            raise ValueError("n_buckets must be a power of two")
        self.data, self.n_buckets = data, n_buckets
        self.bucket_keys: list[list[str]] = [[] for _ in range(n_buckets)]
        for k in data:
            self.bucket_keys[bucket_of(k, n_buckets)].append(k)
        level = [bucket_hash(data, ks) for ks in self.bucket_keys]
        self.levels: list[list[bytes]] = [level]                           # levels[0] = leaves ... levels[-1] = [root]
        while len(level) > 1:
            level = [_sha(level[i] + level[i + 1]) for i in range(0, len(level), 2)]
            self.levels.append(level)

    @property
    def root(self) -> bytes:
        return self.levels[-1][0]

    def node(self, depth: int, index: int) -> bytes:
        """depth 0 = root; depth == height = leaves."""
        return self.levels[len(self.levels) - 1 - depth][index]

    @property
    def height(self) -> int:
        return len(self.levels) - 1


@dataclass
class Meter:
    node_comparisons: int = 0
    key_comparisons: int = 0
    buckets_opened: int = 0


@dataclass
class Diff:
    changed: set[str] = field(default_factory=set)           # in both, different values
    missing_in_b: set[str] = field(default_factory=set)      # only in A
    extra_in_b: set[str] = field(default_factory=set)        # only in B
    meter: Meter = field(default_factory=Meter)

    def keys(self) -> set[str]:
        return self.changed | self.missing_in_b | self.extra_in_b


def diff_trees(a: MerkleTree, b: MerkleTree) -> Diff:
    if a.n_buckets != b.n_buckets:
        raise ValueError("trees must use the same bucket count (otherwise leaves are not comparable)")
    out = Diff()
    m = out.meter

    def walk(depth: int, idx: int) -> None:
        m.node_comparisons += 1
        if a.node(depth, idx) == b.node(depth, idx):
            return                                                          # whole subtree identical: never looked at again
        if depth == a.height:
            m.buckets_opened += 1
            ka, kb = set(a.bucket_keys[idx]), set(b.bucket_keys[idx])
            out.missing_in_b |= ka - kb
            out.extra_in_b |= kb - ka
            for k in ka & kb:
                m.key_comparisons += 1
                if a.data[k] != b.data[k]:
                    out.changed.add(k)
            return
        walk(depth + 1, 2 * idx)
        walk(depth + 1, 2 * idx + 1)
    walk(0, 0)
    return out


def naive_diff(a: Mapping[str, Any], b: Mapping[str, Any]) -> Diff:
    out = Diff()
    for k in a:
        out.meter.key_comparisons += 1
        if k not in b:
            out.missing_in_b.add(k)
        elif a[k] != b[k]:
            out.changed.add(k)
    for k in b:
        out.meter.key_comparisons += 1
        if k not in a:
            out.extra_in_b.add(k)
    return out


def repair(a: dict[str, Any], b: dict[str, Any], d: Diff) -> None:
    """Make B equal to A (A is the source of truth in this demo; real systems use timestamps/vector clocks to pick a winner)."""
    for k in d.changed | d.missing_in_b:
        b[k] = a[k]
    for k in d.extra_in_b:
        b.pop(k, None)
