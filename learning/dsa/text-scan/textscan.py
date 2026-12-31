"""Boyer-Moore string search (bad-character rule) versus the naive scan. CLI: python textscan.py <pattern> <file>."""
from __future__ import annotations

import sys


def naive_search(text: str, pattern: str) -> list[int]:
    """All (possibly overlapping) match positions. An empty pattern matches at every position 0..len(text)."""
    n, m = len(text), len(pattern)
    return [i for i in range(n - m + 1) if text[i : i + m] == pattern]


def last_occurrence(pattern: str) -> dict[str, int]:
    return {ch: i for i, ch in enumerate(pattern)}  # later indices overwrite earlier ones


def boyer_moore(text: str, pattern: str, stats: dict[str, int] | None = None) -> list[int]:
    """All match positions using only the bad-character rule. `stats` (if given) collects `comparisons`."""
    n, m = len(text), len(pattern)
    if m == 0:
        return list(range(n + 1))
    last = last_occurrence(pattern)
    out: list[int] = []
    comps = 0
    s = 0  # current alignment: pattern[0] sits over text[s]
    while s <= n - m:
        j = m - 1
        while j >= 0:  # compare right to left
            comps += 1
            if pattern[j] != text[s + j]:
                break
            j -= 1
        if j < 0:
            out.append(s)
            s += 1  # keep it simple and correct for overlapping matches (the good-suffix rule would shift further)
        else:
            s += max(1, j - last.get(text[s + j], -1))  # align the text char with its last occurrence in the pattern, never move backwards
    if stats is not None:
        stats["comparisons"] = comps
    return out


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("usage: python textscan.py <pattern> <file>", file=sys.stderr)
        return 2
    pattern, path = argv[1], argv[2]
    if not pattern:
        print("pattern must not be empty", file=sys.stderr)
        return 2
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            text = f.read()
    except OSError as e:
        print(f"cannot read {path}: {e.strerror}", file=sys.stderr)
        return 1
    for pos in boyer_moore(text, pattern):
        line = text.count("\n", 0, pos) + 1
        col = pos - (text.rfind("\n", 0, pos) + 1) + 1
        print(f"{pos}\t{line}:{col}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
