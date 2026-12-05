"""KMP substring search plus a grep-like highlighter CLI."""
from __future__ import annotations

import argparse
import sys


def build_lps(pattern: str) -> list[int]:
    """lps[i] = length of the longest PROPER prefix of pattern[:i+1] that is also its suffix."""
    lps = [0] * len(pattern)
    length = 0
    for i in range(1, len(pattern)):
        while length and pattern[i] != pattern[length]:
            length = lps[length - 1]          # fall back to the next-best border
        if pattern[i] == pattern[length]:
            length += 1
        lps[i] = length
    return lps


def kmp_search(text: str, pattern: str) -> list[int]:
    """Start indices of every (overlapping) occurrence. O(n + m); text pointer never moves back."""
    if not pattern:
        return []
    lps, matches, j = build_lps(pattern), [], 0
    for i, ch in enumerate(text):
        while j and ch != pattern[j]:
            j = lps[j - 1]
        if ch == pattern[j]:
            j += 1
        if j == len(pattern):
            matches.append(i - j + 1)
            j = lps[j - 1]                    # keep going: allows overlapping matches
    return matches


def naive_search(text: str, pattern: str) -> list[int]:
    if not pattern:
        return []
    return [i for i in range(len(text) - len(pattern) + 1) if text[i:i + len(pattern)] == pattern]


def highlight(line: str, starts: list[int], length: int, on: str = "[", off: str = "]") -> str:
    """Wrap matches (merging overlaps so brackets stay balanced)."""
    out, pos = [], 0
    spans = []
    for s in starts:
        if spans and s < spans[-1][1]:
            spans[-1][1] = s + length
        else:
            spans.append([s, s + length])
    for s, e in spans:
        out.append(line[pos:s] + on + line[s:e] + off)
        pos = e
    return "".join(out) + line[pos:]


def search_lines(lines: list[str], pattern: str, ignore_case: bool = False):
    needle = pattern.lower() if ignore_case else pattern
    for lineno, line in enumerate(lines, 1):
        hay = line.lower() if ignore_case else line
        starts = kmp_search(hay, needle)
        if starts:
            yield lineno, starts, highlight(line, starts, len(pattern))


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="KMP highlighter")
    p.add_argument("pattern")
    p.add_argument("file", nargs="?", help="defaults to stdin")
    p.add_argument("-i", "--ignore-case", action="store_true")
    args = p.parse_args(argv)
    if not args.pattern:
        p.error("pattern must not be empty")
    src = open(args.file, encoding="utf-8", errors="replace") if args.file else sys.stdin
    with src:
        lines = src.read().splitlines()
    found = 0
    for lineno, starts, shown in search_lines(lines, args.pattern, args.ignore_case):
        found += len(starts)
        print(f"{lineno}: offsets {starts}  {shown}")
    print(f"{found} match(es)")
    return 0 if found else 1


if __name__ == "__main__":
    raise SystemExit(main())
