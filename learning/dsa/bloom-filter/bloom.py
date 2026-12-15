"""Bloom filter from scratch: a bytearray of bits plus k derived hash positions. No false negatives."""
from __future__ import annotations

import hashlib
import math
from typing import Iterable, Union

Item = Union[str, bytes]


def optimal_params(n: int, p: float) -> tuple[int, int]:
    """Bits m and hash count k for n expected items at target false-positive rate p."""
    if n < 1 or not 0 < p < 1:
        raise ValueError("need n >= 1 and 0 < p < 1")
    m = math.ceil(-n * math.log(p) / (math.log(2) ** 2))
    k = max(1, round(m / n * math.log(2)))
    return m, k


def expected_fp_rate(m: int, k: int, n: int) -> float:
    """Theory: p ~ (1 - e^(-kn/m))^k."""
    return (1 - math.exp(-k * n / m)) ** k


def _to_bytes(item: Item) -> bytes:
    if isinstance(item, str):
        return item.encode("utf-8")
    if isinstance(item, (bytes, bytearray)):
        return bytes(item)
    raise TypeError("items must be str or bytes")


class BloomFilter:
    def __init__(self, m: int, k: int) -> None:
        if m < 8 or k < 1:
            raise ValueError("need m >= 8 bits and k >= 1")
        self.m, self.k = m, k
        self.bits = bytearray(m // 8 + 1)
        self.count = 0                       # items added (duplicates counted: a Bloom filter can't tell)

    @classmethod
    def for_capacity(cls, n: int, p: float) -> "BloomFilter":
        return cls(*optimal_params(n, p))

    # ---- bit level -----------------------------------------------------------------------
    def _set_bit(self, pos: int) -> None:
        self.bits[pos >> 3] |= 1 << (pos & 7)

    def _get_bit(self, pos: int) -> int:
        return (self.bits[pos >> 3] >> (pos & 7)) & 1

    # ---- k positions from two hashes (Kirsch-Mitzenmacher double hashing) -----------------
    def _positions(self, item: Item) -> list[int]:
        data = _to_bytes(item)
        h1 = int.from_bytes(hashlib.md5(data).digest()[:8], "big")
        h2 = int.from_bytes(hashlib.sha256(data).digest()[:8], "big") | 1   # odd: never 0 mod a power of two
        return [(h1 + i * h2) % self.m for i in range(self.k)]

    def add(self, item: Item) -> None:
        for pos in self._positions(item):
            self._set_bit(pos)
        self.count += 1

    def add_all(self, items: Iterable[Item]) -> None:
        for it in items:
            self.add(it)

    def __contains__(self, item: Item) -> bool:
        """False = definitely never added. True = probably added."""
        return all(self._get_bit(pos) for pos in self._positions(item))

    # ---- introspection ---------------------------------------------------------------------
    def bits_set(self) -> int:
        return sum(bin(b).count("1") for b in self.bits)

    def fill_ratio(self) -> float:
        return self.bits_set() / self.m

    def estimated_items(self) -> float:
        """Invert the fill ratio to estimate distinct items added: n ~ -(m/k) ln(1 - X/m)."""
        x = self.bits_set()
        return float("inf") if x >= self.m else -(self.m / self.k) * math.log(1 - x / self.m)

    def theoretical_fp_rate(self) -> float:
        return expected_fp_rate(self.m, self.k, self.count)

    @property
    def size_bytes(self) -> int:
        return len(self.bits)


class CountingBloomFilter:
    """Bits become small counters so items can be removed. Counters saturate at 255 (never wrap)."""

    def __init__(self, m: int, k: int) -> None:
        if m < 1 or k < 1:
            raise ValueError("need m >= 1 and k >= 1")
        self.m, self.k = m, k
        self.counters = bytearray(m)
        self._helper = BloomFilter(max(m, 8), k)       # reuse the position derivation

    def _positions(self, item: Item) -> list[int]:
        self._helper.m = self.m
        return self._helper._positions(item)

    def add(self, item: Item) -> None:
        for pos in self._positions(item):
            if self.counters[pos] < 255:
                self.counters[pos] += 1

    def __contains__(self, item: Item) -> bool:
        return all(self.counters[p] > 0 for p in self._positions(item))

    def remove(self, item: Item) -> bool:
        """Only remove things that appear present, otherwise decrementing could erase OTHER items.
        Still unsafe for a false positive; callers must only remove items they really added."""
        if item not in self:
            return False
        for pos in self._positions(item):
            if self.counters[pos] < 255:               # a saturated counter is stuck: never decrement
                self.counters[pos] -= 1
        return True
