"""Rabin-Karp rolling hash: substring search, multi-pattern search, duplicate lines and k-grams.

hash(s) = sum(ord(s[i]) * BASE^(m-1-i)) mod PRIME. Sliding the window one step is O(1):
    new = ((old - ord(dropped) * BASE^(m-1)) * BASE + ord(added)) mod PRIME
A hash match is only a CANDIDATE: every report is confirmed by comparing the real strings.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Iterator

BASE = 256
PRIME = 1_000_000_007


@dataclass
class Stats:
    candidates: int = 0       # hash matches
    collisions: int = 0       # candidates that failed verification (hash equal, strings different)


def hash_str(s: str, base: int = BASE, prime: int = PRIME) -> int:
    h = 0
    for ch in s:
        h = (h * base + ord(ch)) % prime
    return h


def roll(h: int, dropped: str, added: str, power: int, base: int = BASE, prime: int = PRIME) -> int:
    """Hash of the next window; `power` = base^(m-1) mod prime, precomputed once."""
    return ((h - ord(dropped) * power) * base + ord(added)) % prime


def windows(text: str, m: int, base: int = BASE, prime: int = PRIME) -> Iterator[tuple[int, int]]:
    """Yield (start, hash) for every length-m window in O(n) total."""
    n = len(text)
    if m < 1:
        raise ValueError("window length must be >= 1")
    if m > n:
        return
    power = pow(base, m - 1, prime)
    h = hash_str(text[:m], base, prime)
    for i in range(n - m + 1):
        yield i, h
        if i < n - m:
            h = roll(h, text[i], text[i + m], power, base, prime)


def search(text: str, pattern: str, base: int = BASE, prime: int = PRIME, stats: Stats | None = None) -> list[int]:
    """All (overlapping) start indexes of pattern in text. Average O(n + m)."""
    if not pattern:
        raise ValueError("pattern must be non-empty")
    ph = hash_str(pattern, base, prime)
    m = len(pattern)
    out = []
    for i, h in windows(text, m, base, prime):
        if h == ph:
            if stats:
                stats.candidates += 1
            if text[i:i + m] == pattern:          # verify: a hash match is not a match
                out.append(i)
            elif stats:
                stats.collisions += 1
    return out


def search_many(text: str, patterns: list[str], base: int = BASE, prime: int = PRIME) -> dict[str, list[int]]:
    """Rabin-Karp's real strength: many equal-length patterns in ONE pass over the text."""
    if not patterns or any(not p for p in patterns):
        raise ValueError("patterns must be non-empty strings")
    if len({len(p) for p in patterns}) != 1:
        raise ValueError("search_many needs patterns of equal length (group by length otherwise)")
    m = len(patterns[0])
    by_hash: dict[int, list[str]] = defaultdict(list)
    for p in dict.fromkeys(patterns):
        by_hash[hash_str(p, base, prime)].append(p)
    found: dict[str, list[int]] = {p: [] for p in patterns}
    for i, h in windows(text, m, base, prime):
        for p in by_hash.get(h, ()):
            if text[i:i + m] == p:
                found[p].append(i)
    return found


def duplicate_lines(lines: list[str], base: int = BASE, prime: int = PRIME, stats: Stats | None = None) -> list[list[int]]:
    """Groups of line numbers (0-based) holding identical text. Hash first, then verify."""
    buckets: dict[int, list[int]] = defaultdict(list)
    for i, line in enumerate(lines):
        buckets[hash_str(line, base, prime)].append(i)
    groups = []
    for idxs in buckets.values():
        if len(idxs) < 2:
            continue
        by_text: dict[str, list[int]] = defaultdict(list)
        for i in idxs:
            by_text[lines[i]].append(i)
        if stats:
            stats.candidates += len(idxs)
            stats.collisions += len(idxs) - max(len(v) for v in by_text.values())
        groups.extend(v for v in by_text.values() if len(v) > 1)
    return sorted(groups)


def duplicate_kgrams(text: str, k: int, base: int = BASE, prime: int = PRIME) -> dict[str, list[int]]:
    """Every length-k substring that occurs more than once -> its start positions (overlaps allowed)."""
    buckets: dict[int, list[int]] = defaultdict(list)
    for i, h in windows(text, k, base, prime):
        buckets[h].append(i)
    out: dict[str, list[int]] = {}
    for idxs in buckets.values():
        if len(idxs) < 2:
            continue
        by_text: dict[str, list[int]] = defaultdict(list)
        for i in idxs:
            by_text[text[i:i + k]].append(i)          # verification: group by REAL text
        out.update({t: v for t, v in by_text.items() if len(v) > 1})
    return out


def naive_search(text: str, pattern: str) -> list[int]:
    """O(n*m) worst case reference."""
    m = len(pattern)
    return [i for i in range(len(text) - m + 1) if text[i:i + m] == pattern]
