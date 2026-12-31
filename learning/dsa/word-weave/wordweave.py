"""WordWeave: Word Break, from brute force to Trie-pruned DP, plus Word Break II (all segmentations).

  can_break_brute   exponential recursion                      (the correct-but-slow starting point)
  can_break_memo    top-down, memo keyed by START INDEX        O(n^2) slicing/hash work
  can_break_dp      bottom-up dp[i] = first i chars breakable  O(n^2) (+ slicing cost)
  can_break_trie    same DP, but the dictionary check is one Trie walk per start index; stops as soon as no word can continue
  count_splits      how many segmentations exist (DP, no enumeration, safe on huge counts)
  all_splits        every segmentation, via predecessor lists + backtracking; `limit` stops the output explosion
Words are matched exactly (case-sensitive). Empty dictionary entries are ignored; the empty string is breakable (zero words).
"""
from __future__ import annotations

import sys
from functools import lru_cache
from typing import Iterable, Optional


def _clean(words: Iterable[str]) -> set[str]:
    return {w for w in words if w}


# ------------------------------------------------------------------ 1. brute force
def can_break_brute(s: str, words: Iterable[str]) -> bool:
    ws = _clean(words)

    def go(i: int) -> bool:
        if i == len(s):
            return True
        return any(s[i:j] in ws and go(j) for j in range(i + 1, len(s) + 1))
    return go(0)


# ------------------------------------------------------------------ 2. memoised
def can_break_memo(s: str, words: Iterable[str]) -> bool:
    """Memo key = start index: the ONLY thing that differs between calls (the rest of the problem is s[i:])."""
    ws = _clean(words)
    n = len(s)
    max_len = max(map(len, ws), default=0)           # no word is longer than this: don't slice (and hash) longer candidates
    memo: dict[int, bool] = {}

    def go(i: int) -> bool:
        if i == n:
            return True
        if i in memo:
            return memo[i]
        memo[i] = any(s[i:j] in ws and go(j) for j in range(i + 1, min(n, i + max_len) + 1))
        return memo[i]
    old = sys.getrecursionlimit()
    sys.setrecursionlimit(max(old, n * 2 + 100))
    try:
        return go(0)
    finally:
        sys.setrecursionlimit(old)


# ------------------------------------------------------------------ 3. bottom-up
def can_break_dp(s: str, words: Iterable[str]) -> bool:
    ws = _clean(words)
    max_len = max(map(len, ws), default=0)          # a word can't be longer than the longest dictionary word: skip impossible j
    dp = [False] * (len(s) + 1)
    dp[0] = True
    for i in range(1, len(s) + 1):
        for j in range(max(0, i - max_len), i):
            if dp[j] and s[j:i] in ws:
                dp[i] = True
                break
    return dp[len(s)]


# ------------------------------------------------------------------ 4. Trie
class Trie:
    __slots__ = ("kids", "end")

    def __init__(self) -> None:
        self.kids: dict[str, "Trie"] = {}
        self.end = False

    @classmethod
    def build(cls, words: Iterable[str]) -> "Trie":
        root = cls()
        for w in _clean(words):
            node = root
            for ch in w:
                node = node.kids.setdefault(ch, cls())
            node.end = True
        return root


def _ends_from(s: str, j: int, root: Trie):
    """Yield every i such that s[j:i] is a dictionary word, with ONE walk from j (stops when no word can continue)."""
    node = root
    for i in range(j, len(s)):
        node = node.kids.get(s[i])
        if node is None:
            return
        if node.end:
            yield i + 1


def can_break_trie(s: str, words: Iterable[str]) -> bool:
    root = Trie.build(words)
    n = len(s)
    reach = [False] * (n + 1)                        # forward DP: reach[j] True -> extend from j
    reach[0] = True
    for j in range(n):
        if reach[j]:
            for i in _ends_from(s, j, root):
                reach[i] = True
            if reach[n]:
                return True
    return reach[n]


# ------------------------------------------------------------------ Word Break II
def count_splits(s: str, words: Iterable[str]) -> int:
    root = Trie.build(words)
    n = len(s)
    ways = [0] * (n + 1)
    ways[0] = 1
    for j in range(n):
        if ways[j]:
            for i in _ends_from(s, j, root):
                ways[i] += ways[j]
    return ways[n]


def all_splits(s: str, words: Iterable[str], limit: Optional[int] = 1000) -> list[list[str]]:
    """Every segmentation as a list of words, in dictionary-walk order. The number of answers can be exponential
    ("aaaa...a" with {"a","aa"} is Fibonacci), so `limit` caps the output (None = unlimited, at your own risk)."""
    if limit is not None and limit < 0:
        raise ValueError("limit must be >= 0 or None")
    root = Trie.build(words)
    n = len(s)
    preds: list[list[int]] = [[] for _ in range(n + 1)]        # preds[i] = every j such that s[j:i] is a word AND 0..j is breakable
    reach = [False] * (n + 1)
    reach[0] = True
    for j in range(n):
        if reach[j]:
            for i in _ends_from(s, j, root):
                reach[i] = True
                preds[i].append(j)
    out: list[list[str]] = []
    if not reach[n]:
        return out
    path: list[str] = []

    def back(i: int) -> bool:                                    # returns False to stop (limit hit)
        if i == 0:
            out.append(path[::-1])
            return limit is None or len(out) < limit
        for j in preds[i]:
            path.append(s[j:i])
            ok = back(j)
            path.pop()
            if not ok:
                return False
        return True
    if limit == 0:
        return out
    if n == 0:
        return [[]]
    back(n)
    return out


def split_slug(s: str, words: Iterable[str], limit: int = 20) -> str:
    sols = all_splits(s, words, limit)
    if not sols:
        return "no valid split found"
    return "\n".join(" ".join(x) for x in sols)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit("usage: python wordweave.py SLUG DICTIONARY_FILE   (one word per line)")
    dictionary = [l.strip() for l in open(sys.argv[2], encoding="utf-8") if l.strip()]
    print(split_slug(sys.argv[1], dictionary))
