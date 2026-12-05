"""Suffix array (naive + prefix doubling), Kasai LCP, longest repeated substring.

    python repeatfinder.py file.txt
"""
from __future__ import annotations


def suffix_array_naive(s: str) -> list[int]:
    """O(n^2 log n). Correctness oracle for the fast version."""
    return sorted(range(len(s)), key=lambda i: s[i:])


def suffix_array(s: str) -> list[int]:
    """Prefix doubling, O(n log^2 n).

    Invariant: after the round with step k, `rank[i]` orders suffixes by their first 2k characters.
    Comparing (rank[i], rank[i+k]) compares 2k characters using only previous work, with no
    re-scanning. Stops early once all ranks are distinct (random text needs few rounds).
    """
    n = len(s)
    if n == 0:
        return []
    sa = list(range(n))
    rank = [ord(c) for c in s]
    k = 1
    while True:
        def key(i: int, k: int = k) -> tuple[int, int]:
            return (rank[i], rank[i + k] if i + k < n else -1)

        sa.sort(key=key)
        new_rank = [0] * n
        for j in range(1, n):
            new_rank[sa[j]] = new_rank[sa[j - 1]] + (key(sa[j]) != key(sa[j - 1]))
        rank = new_rank
        if rank[sa[-1]] == n - 1:
            return sa
        k *= 2


def lcp_array(s: str, sa: list[int]) -> list[int]:
    """Kasai, O(n). lcp[j] = LCP of suffixes sa[j-1] and sa[j]; lcp[0] = 0.

    Walk suffixes in TEXT order. If suffix i shares h characters with its predecessor in sorted
    order, suffix i+1 shares at least h-1 with its own predecessor (drop the first character),
    so h only ever decreases by 1 per step: total work is O(n) amortised.
    """
    n = len(s)
    rank = [0] * n
    for pos, i in enumerate(sa):
        rank[i] = pos
    lcp = [0] * n
    h = 0
    for i in range(n):
        if rank[i] > 0:
            j = sa[rank[i] - 1]
            while i + h < n and j + h < n and s[i + h] == s[j + h]:
                h += 1
            lcp[rank[i]] = h
            if h:
                h -= 1
        else:
            h = 0
    return lcp


def longest_repeated_substring(s: str) -> tuple[str, list[int]]:
    """Longest substring occurring at least twice (occurrences may overlap).

    Returns (substring, sorted start positions of every occurrence).
    """
    if len(s) < 2:
        return "", []
    sa = suffix_array(s)
    lcp = lcp_array(s, sa)
    best = max(range(len(lcp)), key=lcp.__getitem__)
    length = lcp[best]
    if length == 0:
        return "", []
    # all suffixes sharing this prefix form a contiguous block around `best`
    lo = best - 1
    while lo > 0 and lcp[lo] >= length:
        lo -= 1
    hi = best
    while hi + 1 < len(sa) and lcp[hi + 1] >= length:
        hi += 1
    positions = sorted(sa[lo : hi + 1])
    return s[sa[best] : sa[best] + length], positions


def longest_common_substring(a: str, b: str, sep: str = "\x00") -> str:
    """Longest common substring of two strings via one suffix array over a + sep + b.

    The separator must occur in neither string, so no match can span the boundary.
    Only adjacent suffixes that come from different halves count.
    """
    if sep in a or sep in b:
        raise ValueError("separator occurs in input")
    s = a + sep + b
    sa = suffix_array(s)
    lcp = lcp_array(s, sa)
    boundary = len(a)
    best_len, best_at = 0, 0
    for j in range(1, len(sa)):
        if (sa[j - 1] < boundary) != (sa[j] < boundary) and lcp[j] > best_len:
            best_len, best_at = lcp[j], sa[j]
    return s[best_at : best_at + best_len]
