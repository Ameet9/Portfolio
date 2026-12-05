"""N-Queens with a backtracking trace, plus an O(1)-per-check bitmask solver.

Board representation: ``positions[row] = col`` (one queen per row, so a 1D list
is enough). ``-1`` means "no queen placed in this row yet".
"""
from __future__ import annotations

import argparse
import time
from dataclasses import dataclass, field
from typing import Callable

UNPLACED = -1


def is_safe(positions: list[int], row: int, col: int) -> bool:
    """True if a queen at (row, col) does not attack any queen in rows < row.

    Two cells share a diagonal iff |row diff| == |col diff|.
    """
    for r in range(row):
        c = positions[r]
        if c == col or abs(row - r) == abs(col - c):
            return False
    return True


def render_board(positions: list[int], n: int, upto: int | None = None) -> str:
    """Draw the board with ``Q`` for queens and ``.`` for empty cells.

    Only rows ``0..upto`` are drawn with queens (default: all rows).
    """
    last = n - 1 if upto is None else upto
    lines = []
    for r in range(n):
        q = positions[r] if r <= last else UNPLACED
        lines.append(" ".join("Q" if c == q else "." for c in range(n)))
    return "\n".join(lines)


@dataclass
class Stats:
    solutions: int = 0
    backtracks: int = 0
    placements: int = 0
    found: list[list[int]] = field(default_factory=list)


def solve(
    n: int,
    emit: Callable[[str], None] | None = None,
    stop_after: int | None = None,
) -> Stats:
    """Solve N-Queens by backtracking, emitting a trace line per step.

    ``emit`` receives human-readable trace text (pass ``print`` to watch it).
    ``stop_after`` stops once that many solutions were found (None = all).
    """
    if n < 1:
        raise ValueError("n must be >= 1")
    say = emit or (lambda _msg: None)
    positions = [UNPLACED] * n
    stats = Stats()

    def recurse(row: int) -> bool:
        """Returns True when the search should stop early."""
        if row == n:
            stats.solutions += 1
            stats.found.append(positions.copy())
            say(f"*** Solution #{stats.solutions} ***\n{render_board(positions, n)}\n")
            return stop_after is not None and stats.solutions >= stop_after
        placed_any = False
        for col in range(n):
            if not is_safe(positions, row, col):
                continue
            placed_any = True
            positions[row] = col
            stats.placements += 1
            say(f"Placing queen at row {row}, col {col}\n{render_board(positions, n, row)}\n")
            if recurse(row + 1):
                return True
            positions[row] = UNPLACED  # undo
            stats.backtracks += 1
            say(f"Backtrack: undoing row {row}, col {col}\n")
        if not placed_any:
            say(f"Dead end: no valid column in row {row}\n")
        return False

    recurse(0)
    return stats


def solve_bitmask(n: int) -> tuple[int, int]:
    """Count solutions using bitmasks. Returns (solutions, backtracks).

    cols / diag1 / diag2 are integers whose set bits mark attacked columns and
    the two diagonal directions, so each safety check is O(1) bit arithmetic.
    """
    if n < 1:
        raise ValueError("n must be >= 1")
    full = (1 << n) - 1
    solutions = 0
    backtracks = 0

    def recurse(cols: int, d1: int, d2: int) -> None:
        nonlocal solutions, backtracks
        if cols == full:
            solutions += 1
            return
        free = full & ~(cols | d1 | d2)
        while free:
            bit = free & -free  # lowest set bit = next candidate column
            free ^= bit
            recurse(cols | bit, ((d1 | bit) << 1) & full, (d2 | bit) >> 1)
            backtracks += 1

    recurse(0, 0, 0)
    return solutions, backtracks


def benchmark(n: int) -> dict[str, float]:
    t0 = time.perf_counter()
    list_stats = solve(n)
    t1 = time.perf_counter()
    bit_solutions, _ = solve_bitmask(n)
    t2 = time.perf_counter()
    assert list_stats.solutions == bit_solutions
    return {"list_s": t1 - t0, "bitmask_s": t2 - t1, "solutions": bit_solutions}


def main() -> None:
    p = argparse.ArgumentParser(description="N-Queens backtracking visualizer")
    p.add_argument("n", type=int, nargs="?", default=6)
    p.add_argument("--quiet", action="store_true", help="only print the summary")
    p.add_argument("--first", type=int, default=None, help="stop after K solutions")
    p.add_argument("--bench", action="store_true", help="compare list vs bitmask")
    args = p.parse_args()

    if args.bench:
        r = benchmark(args.n)
        speedup = r["list_s"] / r["bitmask_s"] if r["bitmask_s"] else float("inf")
        print(f"N={args.n}: {int(r['solutions'])} solutions | list {r['list_s']:.3f}s | "
              f"bitmask {r['bitmask_s']:.3f}s | {speedup:.1f}x faster")
        return

    stats = solve(args.n, None if args.quiet else print, args.first)
    print(f"N={args.n}: {stats.solutions} solutions, {stats.placements} placements, "
          f"{stats.backtracks} backtracks")


if __name__ == "__main__":
    main()
