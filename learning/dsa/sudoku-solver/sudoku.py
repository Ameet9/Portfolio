"""Sudoku via backtracking, with optional MRV (most-constrained-cell-first) heuristic."""
from __future__ import annotations

import argparse
from dataclasses import dataclass, field

Board = list[list[int]]


class InvalidPuzzle(ValueError):
    pass


def parse(text: str) -> Board:
    """81 chars; digits 1-9, '.' or '0' for empty. Whitespace ignored."""
    cells = [c for c in text if not c.isspace()]
    if len(cells) != 81 or any(c not in "0123456789." for c in cells):
        raise InvalidPuzzle("puzzle must be 81 characters of 0-9 or '.'")
    return [[0 if c in "0." else int(c) for c in cells[r * 9:(r + 1) * 9]] for r in range(9)]


def is_valid(board: Board, row: int, col: int, num: int) -> bool:
    if num in board[row] or any(board[r][col] == num for r in range(9)):
        return False
    br, bc = row // 3 * 3, col // 3 * 3
    return all(board[r][c] != num for r in range(br, br + 3) for c in range(bc, bc + 3))


def validate_initial(board: Board) -> None:
    """Reject puzzles whose given digits already conflict."""
    for r in range(9):
        for c in range(9):
            n = board[r][c]
            if n:
                board[r][c] = 0
                ok = is_valid(board, r, c, n)
                board[r][c] = n
                if not ok:
                    raise InvalidPuzzle(f"conflicting digit {n} at row {r + 1}, col {c + 1}")


def candidates(board: Board, row: int, col: int) -> list[int]:
    return [n for n in range(1, 10) if is_valid(board, row, col, n)]


@dataclass
class Stats:
    attempts: int = 0          # digit placements tried
    backtracks: int = 0        # placements undone
    snapshots: list[Board] = field(default_factory=list)


def _next_cell(board: Board, mrv: bool):
    best, best_c = None, None
    for r in range(9):
        for c in range(9):
            if board[r][c] == 0:
                if not mrv:
                    return (r, c), candidates(board, r, c)
                cands = candidates(board, r, c)
                if best_c is None or len(cands) < len(best_c):
                    best, best_c = (r, c), cands
                    if len(cands) <= 1:
                        return best, best_c
    return best, best_c


def solve(board: Board, mrv: bool = True, stats: Stats | None = None, snapshot_every: int = 0) -> bool:
    """Mutates board in place. choose -> explore -> un-choose."""
    stats = stats if stats is not None else Stats()
    cell, cands = _next_cell(board, mrv)
    if cell is None:
        return True                       # no empty cell: solved
    r, c = cell
    for n in cands:
        board[r][c] = n                   # choose
        stats.attempts += 1
        if snapshot_every and stats.attempts % snapshot_every == 0:
            stats.snapshots.append([row[:] for row in board])
        if solve(board, mrv, stats, snapshot_every):   # explore
            return True
        board[r][c] = 0                   # un-choose: undo the dead-end guess
        stats.backtracks += 1
    return False


def render(board: Board) -> str:
    lines = []
    for r, row in enumerate(board):
        if r and r % 3 == 0:
            lines.append("------+-------+------")
        lines.append(" | ".join(" ".join(str(n) if n else "." for n in row[i:i + 3]) for i in (0, 3, 6)))
    return "\n".join(lines)


def solve_puzzle(text: str, mrv: bool = True) -> tuple[Board, Stats]:
    board = parse(text)
    validate_initial(board)
    stats = Stats()
    if not solve(board, mrv, stats):
        raise InvalidPuzzle("puzzle has no solution")
    return board, stats


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("puzzle", nargs="?", default=(
        "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79"))
    args = p.parse_args()
    print(render(parse(args.puzzle)), "\n")
    for mrv in (False, True):
        solved, stats = solve_puzzle(args.puzzle, mrv=mrv)
        print(f"{'MRV' if mrv else 'scan-order':10} attempts={stats.attempts:>7} backtracks={stats.backtracks}")
    print("\n" + render(solved))


if __name__ == "__main__":
    main()
