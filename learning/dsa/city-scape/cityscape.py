"""CityScape: Trapping Rain Water three ways (brute force O(n^2), prefix/suffix DP O(n)/O(n), two pointers O(n)/O(1)).

water[i] = max(0, min(max_left[i], max_right[i]) - height[i])
"""
from __future__ import annotations

import sys
from typing import Sequence

MAX_N = 5_000_000


def _check(h: Sequence[int]) -> None:
    if len(h) > MAX_N:
        raise ValueError("too many buildings")
    for x in h:
        if not isinstance(x, int) or isinstance(x, bool) or x < 0:
            raise ValueError("heights must be non-negative integers")


def brute_force(h: Sequence[int]) -> int:
    _check(h)
    total = 0
    for i in range(len(h)):
        left = max(h[: i + 1])                    # includes i itself, so the bound is never below the building
        right = max(h[i:])
        total += min(left, right) - h[i]
    return total


def water_levels(h: Sequence[int]) -> list[int]:
    """Per-index trapped water via the DP (prefix/suffix max arrays). Used by the visualiser and for reconstruction."""
    _check(h)
    n = len(h)
    if n == 0:
        return []
    left = [0] * n
    right = [0] * n
    left[0] = h[0]
    for i in range(1, n):
        left[i] = max(left[i - 1], h[i])
    right[-1] = h[-1]
    for i in range(n - 2, -1, -1):
        right[i] = max(right[i + 1], h[i])
    return [min(left[i], right[i]) - h[i] for i in range(n)]


def dp(h: Sequence[int]) -> int:
    return sum(water_levels(h))


def two_pointers(h: Sequence[int]) -> int:
    """Move the pointer on the side with the smaller running max: that side's max is the true bound there,
    because the other side already has something at least as tall (or taller) waiting."""
    _check(h)
    l, r = 0, len(h) - 1
    lmax = rmax = total = 0
    while l < r:
        if h[l] <= h[r]:
            lmax = max(lmax, h[l])
            total += lmax - h[l]
            l += 1
        else:
            rmax = max(rmax, h[r])
            total += rmax - h[r]
            r -= 1
    return total


def render(h: Sequence[int]) -> str:
    """ASCII skyline: # building, ~ trapped water."""
    w = water_levels(h)
    top = max((a + b for a, b in zip(h, w)), default=0)
    rows = []
    for level in range(top, 0, -1):
        rows.append("".join("#" if level <= h[i] else "~" if level <= h[i] + w[i] else " " for i in range(len(h))))
    rows.append("-" * len(h))
    return "\n".join(rows)


def main(argv: list[str] | None = None) -> int:
    args = (argv if argv is not None else sys.argv[1:]) or ["0,1,0,2,1,0,1,3,2,1,2,1"]
    try:
        h = [int(x) for x in args[0].split(",") if x.strip() != ""]
        print(render(h)); print(f"trapped water: {two_pointers(h)}")
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr); return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
