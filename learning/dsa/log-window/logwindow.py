"""Minimum window over ANY sequence, then applied to characters and to log lines.

Core idea: each position contributes a Counter of "tokens" (a char contributes itself, a log
line contributes the keywords it contains). Find the shortest contiguous run of positions whose
combined counts satisfy `need`. Same algorithm either way; only the unit changes.
"""
from __future__ import annotations

from collections import Counter
from typing import Optional, Sequence

Span = tuple[int, int]  # [start, end) in positions


def _check_need(need: Counter) -> None:
    if not need or any(v <= 0 for v in need.values()):
        raise ValueError("need must be non-empty with positive counts")


def min_window(items: Sequence[Counter], need: Counter, min_types: Optional[int] = None) -> Optional[Span]:
    """Shortest [start, end) whose summed counts meet `need`; earliest wins ties; None if impossible.

    have = number of token types currently satisfied (count >= need). It changes only at the
    moment a count crosses its threshold, so validity is an O(1) integer check, not a dict compare.
    `min_types` relaxes validity to "at least K of the needed types satisfied".
    O(total tokens): both pointers only move forward (amortised).
    """
    _check_need(need)
    target = len(need) if min_types is None else min_types
    if not 1 <= target <= len(need):
        raise ValueError("min_types must be between 1 and the number of needed types")
    window: Counter = Counter()
    have = 0
    best: Optional[Span] = None
    left = 0
    for right, item in enumerate(items):
        for tok, n in item.items():
            if tok in need:
                before = window[tok]
                window[tok] += n
                if before < need[tok] <= window[tok]:      # crossed up: newly satisfied
                    have += 1
        while have >= target:                              # valid: record, then try to shrink
            if best is None or right + 1 - left < best[1] - best[0]:
                best = (left, right + 1)
            for tok, n in items[left].items():
                if tok in need:
                    before = window[tok]
                    window[tok] -= n
                    if before >= need[tok] > window[tok]:  # crossed down: newly broken
                        have -= 1
            left += 1
    return best


def min_window_brute(items: Sequence[Counter], need: Counter, min_types: Optional[int] = None) -> Optional[Span]:
    """O(n^2 * k) oracle: try every span, shortest then earliest."""
    _check_need(need)
    target = len(need) if min_types is None else min_types
    best: Optional[Span] = None
    for i in range(len(items)):
        total: Counter = Counter()
        for j in range(i, len(items)):
            total.update(items[j])
            if sum(total[t] >= c for t, c in need.items()) >= target:
                if best is None or j + 1 - i < best[1] - best[0]:
                    best = (i, j + 1)
                break  # extending j only makes it longer
    return best


def min_window_string(text: str, target: str) -> str:
    """Classic LeetCode 76 as a thin wrapper: each char is one position."""
    if not target:
        return ""
    span = min_window([Counter(c) for c in text], Counter(target))
    return "" if span is None else text[span[0]:span[1]]


def line_items(lines: Sequence[str], keywords: Sequence[str]) -> list[Counter]:
    """Per line: how many times each keyword occurs (case-insensitive substring match)."""
    kws = [k.lower() for k in keywords]
    out = []
    for line in lines:
        low = line.lower()
        out.append(Counter({k: low.count(k) for k in kws if k in low}))
    return out


def search_lines(lines: Sequence[str], keywords: Sequence[str], min_types: Optional[int] = None) -> Optional[Span]:
    kws = [k for k in dict.fromkeys(k.lower() for k in keywords) if k]   # dedupe, drop empties
    if not kws:
        raise ValueError("at least one non-empty keyword is required")
    return min_window(line_items(lines, kws), Counter({k: 1 for k in kws}), min_types)
