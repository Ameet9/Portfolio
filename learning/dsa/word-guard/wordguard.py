"""WordGuard: multi-pattern search with the Aho-Corasick automaton (trie + failure links + output links).

One pass over the text finds every occurrence (overlapping ones too) of every pattern:
O(len(text) + total pattern length + matches), independent of the number of patterns.
"""
from __future__ import annotations

import argparse
import sys
from collections import deque
from dataclasses import dataclass


@dataclass(frozen=True, order=True)
class Match:
    start: int          # index into the ORIGINAL text, inclusive
    end: int            # exclusive
    pattern: str        # the pattern as the caller supplied it


def _fold(text: str) -> tuple[str, list[int]]:
    """casefold char by char and remember, for every folded char, which original index it came from.
    (casefold can change length: 'ß' -> 'ss', so folding the whole string would shift every later offset.)"""
    out: list[str] = []
    origin: list[int] = []
    for i, ch in enumerate(text):
        f = ch.casefold()
        out.append(f)
        origin.extend([i] * len(f))
    return "".join(out), origin


class WordGuard:
    MAX_PATTERNS = 1_000_000
    MAX_PATTERN_LEN = 1_000

    def __init__(self, patterns: list[str] | tuple[str, ...], case_insensitive: bool = True):
        if len(patterns) > self.MAX_PATTERNS:
            raise ValueError("too many patterns")
        self.ci = case_insensitive
        self._goto: list[dict[str, int]] = [{}]
        self._fail: list[int] = [0]
        self._out: list[list[str]] = [[]]          # patterns that END exactly at this node
        self._dict_link: list[int] = [0]           # nearest proper-suffix node that ends a pattern (0 = none)
        seen: set[str] = set()
        for p in patterns:
            if not isinstance(p, str) or not p:
                raise ValueError("patterns must be non-empty strings")
            if len(p) > self.MAX_PATTERN_LEN:
                raise ValueError("pattern too long")
            if p not in seen:
                seen.add(p)
                self._insert(p)
        self._build_links()

    # ── construction ─────────────────────────────────────────────────────────
    def _key(self, s: str) -> str:
        return s.casefold() if self.ci else s

    def _insert(self, pattern: str) -> None:
        node = 0
        for ch in self._key(pattern):
            nxt = self._goto[node].get(ch)
            if nxt is None:
                nxt = len(self._goto)
                self._goto.append({}); self._fail.append(0); self._out.append([]); self._dict_link.append(0)
                self._goto[node][ch] = nxt
            node = nxt
        self._out[node].append(pattern)

    def _build_links(self) -> None:
        q: deque[int] = deque()
        for child in self._goto[0].values():       # depth-1 nodes fail to the root
            q.append(child)
        while q:                                    # BFS: a node's failure target is shallower, so already final
            node = q.popleft()
            for ch, child in self._goto[node].items():
                f = self._fail[node]
                while f and ch not in self._goto[f]:
                    f = self._fail[f]
                tgt = self._goto[f].get(ch, 0)
                self._fail[child] = tgt if tgt != child else 0
                self._dict_link[child] = self._fail[child] if self._out[self._fail[child]] else self._dict_link[self._fail[child]]
                q.append(child)

    # ── scanning ─────────────────────────────────────────────────────────────
    def find_all(self, text: str, whole_words: bool = False) -> list[Match]:
        if self.ci:
            folded, origin = _fold(text)
        else:
            folded, origin = text, None
        matches: list[Match] = []
        node = 0
        goto, fail, out, dlink = self._goto, self._fail, self._out, self._dict_link
        for i, ch in enumerate(folded):
            while node and ch not in goto[node]:
                node = fail[node]
            node = goto[node].get(ch, 0)
            n = node if out[node] else dlink[node]
            while n:                                # follow output links: every pattern ending here
                for p in out[n]:
                    flen = len(self._key(p))
                    s_f, e_f = i + 1 - flen, i + 1
                    if origin is None:
                        s, e = s_f, e_f
                    else:
                        s, e = origin[s_f], origin[e_f - 1] + 1
                    if not whole_words or self._is_word(text, s, e):
                        matches.append(Match(s, e, p))
                n = dlink[n]
        return sorted(matches)

    @staticmethod
    def _is_word(text: str, s: int, e: int) -> bool:
        before = text[s - 1] if s > 0 else " "
        after = text[e] if e < len(text) else " "
        return not (before.isalnum() or before == "_") and not (after.isalnum() or after == "_")

    def censor(self, text: str, whole_words: bool = False, mask: str = "*") -> str:
        if len(mask) != 1:
            raise ValueError("mask must be one character")
        chars = list(text)
        for m in self.find_all(text, whole_words):
            for i in range(m.start, m.end):
                chars[i] = mask
        return "".join(chars)

    @property
    def node_count(self) -> int:
        return len(self._goto)


def naive_find_all(text: str, patterns: list[str], case_insensitive: bool = True) -> list[Match]:
    """Baseline/oracle: one str.find loop per pattern (overlapping occurrences included). O(patterns x text)."""
    out: list[Match] = []
    hay = text.casefold() if case_insensitive else text
    if case_insensitive and len(hay) != len(text):
        raise ValueError("naive baseline cannot map offsets when casefold changes length")
    for p in dict.fromkeys(patterns):
        needle = p.casefold() if case_insensitive else p
        i = hay.find(needle)
        while i != -1:
            out.append(Match(i, i + len(needle), p))
            i = hay.find(needle, i + 1)
    return sorted(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Scan text for banned words / alert phrases (Aho-Corasick).")
    ap.add_argument("--words", required=True, help="comma-separated patterns, or @file with one per line")
    ap.add_argument("--text", help="text to scan (default: read stdin)")
    ap.add_argument("--whole-words", action="store_true")
    ap.add_argument("--case-sensitive", action="store_true")
    ap.add_argument("--censor", action="store_true", help="print the text with matches masked")
    a = ap.parse_args(argv)
    words = [w for w in (open(a.words[1:], encoding="utf-8").read().splitlines() if a.words.startswith("@") else a.words.split(",")) if w]
    text = a.text if a.text is not None else sys.stdin.read()
    g = WordGuard(words, case_insensitive=not a.case_sensitive)
    if a.censor:
        print(g.censor(text, a.whole_words))
        return 0
    ms = g.find_all(text, a.whole_words)
    for m in ms:
        print(f"{m.start}-{m.end}\t{m.pattern}\t{text[m.start:m.end]!r}")
    return 1 if ms else 0


if __name__ == "__main__":
    sys.exit(main())
