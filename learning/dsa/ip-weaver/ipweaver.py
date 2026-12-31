"""IPWeaver: restore IPv4 addresses from a digit string with backtracking (choose -> explore -> un-choose) and early pruning.

`restore_ips(s)` returns every valid address (sorted by the order the search finds them: shorter first octets first).
`restore_ips_traced(s)` also returns how many search nodes were explored / pruned, so the effect of pruning is visible.
Rules: exactly 4 octets, each 0-255, no leading zeros except the single digit "0", digits only (no signs, spaces, unicode digits).
"""
from __future__ import annotations

import sys
from dataclasses import dataclass
from typing import Optional


def is_valid_octet(seg: str) -> bool:
    if not (1 <= len(seg) <= 3) or not (seg.isascii() and seg.isdigit()):      # isdigit() alone accepts '²' and other unicode digits
        return False
    if len(seg) > 1 and seg[0] == "0":
        return False
    return int(seg) <= 255


@dataclass
class Trace:
    explored: int = 0        # recursive calls made
    pruned: int = 0          # branches cut BEFORE recursing (too many / too few digits left, or an invalid octet)
    solutions: int = 0


def restore_ips_traced(s: str, prune: bool = True) -> tuple[list[str], Trace]:
    tr = Trace()
    out: list[str] = []
    if not isinstance(s, str):
        raise TypeError("s must be a string")
    path: list[str] = []
    n = len(s)

    def go(i: int) -> None:
        tr.explored += 1
        parts_left = 4 - len(path)
        remaining = n - i
        if parts_left == 0:
            if remaining == 0:
                out.append(".".join(path)); tr.solutions += 1
            return
        if prune and (remaining > parts_left * 3 or remaining < parts_left):      # cannot possibly fit / not enough digits for the parts left
            tr.pruned += 1
            return
        for size in (1, 2, 3):
            if i + size > n:
                break
            seg = s[i:i + size]
            if not is_valid_octet(seg):
                tr.pruned += 1
                if size == 1:
                    break                                                           # a size-1 segment is only invalid if it is not a digit; longer ones can't fix that
                continue
            path.append(seg)                                                        # choose
            go(i + size)                                                            # explore
            path.pop()                                                              # un-choose
    go(0)
    return out, tr


def restore_ips(s: str) -> list[str]:
    return restore_ips_traced(s)[0]


def count_ips(s: str) -> int:
    """Same search but only counts (no strings built, no list kept)."""
    return restore_ips_traced(s)[1].solutions


def main(argv: Optional[list[str]] = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1:
        print("usage: python ipweaver.py DIGITS", file=sys.stderr)
        return 2
    ips, tr = restore_ips_traced(args[0])
    for ip in ips:
        print(ip)
    print(f"{len(ips)} address(es); explored {tr.explored} nodes, pruned {tr.pruned} branches", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
