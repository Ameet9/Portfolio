"""Wildcard matching: `*` = any sequence (incl. empty), `?` = exactly one character. Four implementations."""
from __future__ import annotations

import os
import sys
from functools import lru_cache


def match_recursive(s: str, p: str) -> bool:
    """Exponential brute force: a star either matches nothing or swallows one more character and stays."""
    if not p:
        return not s
    if p[0] == "*":
        return match_recursive(s, p[1:]) or (bool(s) and match_recursive(s[1:], p))
    return bool(s) and (p[0] == "?" or p[0] == s[0]) and match_recursive(s[1:], p[1:])


def match_memo(s: str, p: str) -> bool:
    @lru_cache(maxsize=None)
    def go(i: int, j: int) -> bool:  # indices, not slices: slicing would copy O(n) per call
        if j == len(p):
            return i == len(s)
        if p[j] == "*":
            return go(i, j + 1) or (i < len(s) and go(i + 1, j))
        return i < len(s) and (p[j] == "?" or p[j] == s[i]) and go(i + 1, j + 1)

    # warm the cache from the end so the top-level call never recurses deeply
    for i in range(len(s), -1, -1):
        for j in range(len(p), -1, -1):
            go(i, j)
    return go(0, 0)


def match_table(s: str, p: str) -> bool:
    """dp[i][j]: does s[:i] match p[:j]?"""
    dp = [[False] * (len(p) + 1) for _ in range(len(s) + 1)]
    dp[0][0] = True
    for j in range(1, len(p) + 1):  # the empty string matches only a run of leading stars
        dp[0][j] = dp[0][j - 1] and p[j - 1] == "*"
    for i in range(1, len(s) + 1):
        for j in range(1, len(p) + 1):
            if p[j - 1] == "*":
                dp[i][j] = dp[i][j - 1] or dp[i - 1][j]  # star matches nothing / one more char
            else:
                dp[i][j] = dp[i - 1][j - 1] and (p[j - 1] == "?" or p[j - 1] == s[i - 1])
    return dp[len(s)][len(p)]


def match_rolling(s: str, p: str) -> bool:
    """Same table with O(len(p)) space: each row only reads the row above."""
    prev = [False] * (len(p) + 1)
    prev[0] = True
    for j in range(1, len(p) + 1):
        prev[j] = prev[j - 1] and p[j - 1] == "*"
    for i in range(1, len(s) + 1):
        cur = [False] * (len(p) + 1)
        for j in range(1, len(p) + 1):
            if p[j - 1] == "*":
                cur[j] = cur[j - 1] or prev[j]
            else:
                cur[j] = prev[j - 1] and (p[j - 1] == "?" or p[j - 1] == s[i - 1])
        prev = cur
    return prev[len(p)]


def list_matches(directory: str, pattern: str) -> list[str]:
    """Names (not paths) in `directory` matching `pattern`, sorted. Hidden files need an explicit leading dot, like a shell."""
    out = []
    for name in sorted(os.listdir(directory)):
        if name.startswith(".") and not pattern.startswith("."):
            continue
        if match_table(name, pattern):
            out.append(name)
    return out


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python globmatch.py <directory> <pattern>")
    print("\n".join(list_matches(sys.argv[1], sys.argv[2])))
