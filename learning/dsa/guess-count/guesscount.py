"""HyperLogLog: estimate the number of distinct items in ~1.5 KB regardless of stream size.

Each item is hashed to 64 bits. The first `p` bits pick a register; in the remaining bits we record the
position of the first 1-bit (rank). A register's value ~ log2 of how many items landed in it, so the harmonic
mean of 2^register estimates cardinality. Standard error ~ 1.04 / sqrt(m), m = 2^p.
"""
from __future__ import annotations

import hashlib
import math


def hash64(item: str | bytes) -> int:
    data = item.encode() if isinstance(item, str) else item
    return int.from_bytes(hashlib.blake2b(data, digest_size=8).digest(), "big")


class HyperLogLog:
    def __init__(self, p: int = 12) -> None:
        if not 4 <= p <= 18:
            raise ValueError("p must be in [4, 18]")
        self.p = p
        self.m = 1 << p
        self.registers = [0] * self.m

    @property
    def _alpha(self) -> float:
        if self.m == 16:
            return 0.673
        if self.m == 32:
            return 0.697
        if self.m == 64:
            return 0.709
        return 0.7213 / (1 + 1.079 / self.m)

    def add(self, item: str | bytes) -> None:
        h = hash64(item)
        idx = h >> (64 - self.p)
        rest = h & ((1 << (64 - self.p)) - 1)
        rank = (64 - self.p) - rest.bit_length() + 1  # position of the leftmost 1-bit, 1-based
        if rank > self.registers[idx]:
            self.registers[idx] = rank

    def count(self) -> float:
        raw = self._alpha * self.m * self.m / sum(2.0 ** -r for r in self.registers)
        zeros = self.registers.count(0)
        if raw <= 2.5 * self.m and zeros:
            return self.m * math.log(self.m / zeros)  # small-range correction: linear counting
        return raw

    def merge(self, other: "HyperLogLog") -> "HyperLogLog":
        """Union of two sketches: per-register max. Does not modify either input."""
        if self.p != other.p:
            raise ValueError("cannot merge sketches with different precision")
        out = HyperLogLog(self.p)
        out.registers = [max(a, b) for a, b in zip(self.registers, other.registers)]
        return out

    @property
    def standard_error(self) -> float:
        return 1.04 / math.sqrt(self.m)
