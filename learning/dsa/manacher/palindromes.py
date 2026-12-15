"""Longest palindromic substring three ways: brute force O(n^3), expand-around-center O(n^2), Manacher O(n).

Tie rule (all three agree, so they can be cross-checked exactly): the LEFTMOST longest palindrome.
Empty string -> "".
"""
from __future__ import annotations

import sys


def brute_force(s: str) -> str:
    """Check every substring. Obviously correct, and the oracle for the faster ones."""
    best = ""
    for i in range(len(s)):
        for j in range(i + len(best) + 1, len(s) + 1):          # only substrings longer than the best so far
            sub = s[i:j]
            if sub == sub[::-1]:
                best = sub
    return best


def expand_around_center(s: str) -> str:
    """2n-1 centers: n characters (odd length) and n-1 gaps (even length). Each expands while both ends match."""
    if not s:
        return ""
    start = end = 0                                             # inclusive bounds of the best palindrome
    for center in range(len(s)):
        for lo, hi in ((center, center), (center, center + 1)):   # odd centre, then even centre
            while lo >= 0 and hi < len(s) and s[lo] == s[hi]:
                lo, hi = lo - 1, hi + 1
            lo, hi = lo + 1, hi - 1                             # undo the last failed step
            if hi - lo > end - start:                           # strictly longer: keeps the leftmost on ties
                start, end = lo, hi
    return s[start:end + 1]


_LEFT, _RIGHT, _SEP = object(), object(), None      # none of these can ever equal a character of the input


def manacher_radii(s: str, trace: bool = False, stats: dict | None = None) -> tuple[list, list[int]]:
    """Return (transformed sequence t, p) where p[i] is the palindrome radius at t[i].

    t = [LEFT, SEP, 'a', SEP, 'b', SEP, 'a', SEP, RIGHT] interleaves a separator so every palindrome has odd
    length in t (no odd/even split). LEFT and RIGHT are two distinct sentinel objects that stop the expansion at
    the borders without bounds checks. (Using characters like '^' and '$' for them would break on inputs that
    contain those characters; objects cannot collide.) p[i] equals the length of the palindrome in the ORIGINAL
    string centred there.
    """
    t: list = [_LEFT, _SEP]
    for ch in s:
        t += [ch, _SEP]
    t.append(_RIGHT)
    n = len(t)
    p = [0] * n
    center = right = 0                                          # rightmost palindrome seen: [center-p[center], right]
    for i in range(1, n - 1):
        mirror = 2 * center - i if i < right else None
        if mirror is not None:
            # Symmetry: the mirror of i around `center` already has a known radius, and everything inside
            # the big palindrome reflects. We may reuse it, but never past the right edge.
            p[i] = min(right - i, p[mirror])
        while t[i + 1 + p[i]] == t[i - 1 - p[i]]:               # try to grow beyond what symmetry guarantees
            p[i] += 1
            if stats is not None:
                stats["expansions"] = stats.get("expansions", 0) + 1
        if i + p[i] > right:                                    # this palindrome reaches further right: move the window
            center, right = i, i + p[i]
        if trace:
            print(f"i={i:2d} char={('#' if t[i] is _SEP else t[i])!r:5} mirror={'-' if mirror is None else mirror:>3} "
                  f"radius={p[i]:2d} window=({center},{right})", file=sys.stderr)
    return t, p


def manacher(s: str, trace: bool = False) -> str:
    if not s:
        return ""
    _, p = manacher_radii(s, trace)
    # first maximum in p -> leftmost longest, matching the other two. In t the centre index i maps to
    # original start (i - p[i]) // 2.
    length, centre = max((v, -i) for i, v in enumerate(p))
    centre = -centre
    start = (centre - length) // 2
    return s[start:start + length]


ALGORITHMS = {"brute": brute_force, "expand": expand_around_center, "manacher": manacher}
