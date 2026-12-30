"""ZenMatch: multi-pattern search built on the Z-algorithm.

z_function            Z[i] = length of the longest substring starting at i that
                      equals a prefix of s. O(n) with the Z-box.
find_all              all (overlapping) match positions of one pattern in text,
                      via pattern + SEP + text.
search_many           one Z-run per pattern: O(k * (m + n)).
naive_find_all        loop of str.find (C speed) for comparison.
AhoCorasick           a genuine single pass over the text for all patterns.
concat_patterns_zrun  the "put all patterns in front once" idea. It does NOT
                      work for more than one pattern (see test); kept to show why.
"""
from __future__ import annotations

from collections import deque

_SEP = object()   # a sentinel no string element can equal: the separator "not in either input"


def z_function(s) -> list[int]:
    n = len(s)
    z = [0] * n
    if n:
        z[0] = n
    l = r = 0                                 # Z-box: s[l:r] equals s[0:r-l]
    for i in range(1, n):
        if i < r:
            z[i] = min(r - i, z[i - l])       # reuse: no character comparisons needed
        while i + z[i] < n and s[z[i]] == s[i + z[i]]:
            z[i] += 1                         # only extends past r, so total work is O(n)
        if i + z[i] > r:
            l, r = i, i + z[i]
    return z


def find_all(pattern: str, text: str) -> list[int]:
    if not pattern:
        raise ValueError("empty pattern")
    m = len(pattern)
    z = z_function(list(pattern) + [_SEP] + list(text))
    return [i - m - 1 for i in range(m + 1, len(z)) if z[i] >= m]


def search_many(patterns: list[str], text: str) -> dict[str, list[int]]:
    return {p: find_all(p, text) for p in dict.fromkeys(patterns)}


def naive_find_all(pattern: str, text: str) -> list[int]:
    if not pattern:
        raise ValueError("empty pattern")
    out, i = [], text.find(pattern)
    while i != -1:
        out.append(i)
        i = text.find(pattern, i + 1)
    return out


def concat_patterns_zrun(patterns: list[str], text: str) -> dict[str, list[int]]:
    """Naive single run over patterns[0] + SEP + patterns[1] + SEP ... + text.
    Z only compares against the prefix of the whole string, i.e. the FIRST
    pattern, so every other pattern is silently missed."""
    seq: list = []
    for p in patterns:
        seq += list(p) + [_SEP]
    start = len(seq)
    z = z_function(seq + list(text))
    first = patterns[0]
    return {first: [i - start for i in range(start, len(z)) if z[i] >= len(first)]}


class AhoCorasick:
    """Trie + failure links: all patterns found in one left-to-right pass."""

    def __init__(self, patterns: list[str]) -> None:
        if any(not p for p in patterns):
            raise ValueError("empty pattern")
        self.patterns = list(dict.fromkeys(patterns))
        self.goto: list[dict[str, int]] = [{}]
        self.fail = [0]
        self.out: list[list[str]] = [[]]
        for p in self.patterns:
            node = 0
            for ch in p:
                if ch not in self.goto[node]:
                    self.goto.append({}); self.fail.append(0); self.out.append([])
                    self.goto[node][ch] = len(self.goto) - 1
                node = self.goto[node][ch]
            self.out[node].append(p)
        q = deque(self.goto[0].values())
        while q:
            u = q.popleft()
            for ch, v in self.goto[u].items():
                f = self.fail[u]
                while f and ch not in self.goto[f]:
                    f = self.fail[f]
                self.fail[v] = self.goto[f].get(ch, 0) if self.goto[f].get(ch, 0) != v else 0
                self.out[v] = self.out[v] + self.out[self.fail[v]]
                q.append(v)

    def search(self, text: str) -> dict[str, list[int]]:
        res: dict[str, list[int]] = {p: [] for p in self.patterns}
        node = 0
        for i, ch in enumerate(text):
            while node and ch not in self.goto[node]:
                node = self.fail[node]
            node = self.goto[node].get(ch, 0)
            for p in self.out[node]:
                res[p].append(i - len(p) + 1)
        return res
