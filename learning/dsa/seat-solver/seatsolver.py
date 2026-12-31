"""SeatSolver: N-Queens (seat N people so no two share a row, column or diagonal).

  solve_backtrack(n)   choose -> explore -> un-choose with explicit sets for columns / (row+col) / (row-col)
  solve_bitmask(n)     same search, the three sets are integers; free squares = ~(cols|d1|d2) & full, walk set bits
  count_bitmask(n)     counting only (no board building): the fastest
  count_symmetric(n)   counts using left-right mirror symmetry (only first half of row 0, middle column handled separately)
Boards are lists of column indices: board[r] = column of the queen in row r.
"""
from __future__ import annotations

from typing import Iterator


def _check(n: int) -> None:
    if not isinstance(n, int) or n < 0:
        raise ValueError("n must be a non-negative integer")


def solve_backtrack(n: int) -> list[list[int]]:
    _check(n)
    out: list[list[int]] = []
    cols: set[int] = set(); d1: set[int] = set(); d2: set[int] = set()    # d1: row+col ("/"), d2: row-col ("\")
    board: list[int] = []

    def place(r: int) -> None:
        if r == n:
            out.append(board[:])
            return
        for c in range(n):
            if c in cols or (r + c) in d1 or (r - c) in d2:
                continue
            cols.add(c); d1.add(r + c); d2.add(r - c); board.append(c)      # choose
            place(r + 1)                                                    # explore
            board.pop(); cols.remove(c); d1.remove(r + c); d2.remove(r - c)  # un-choose
    place(0)
    return out


def solve_bitmask(n: int) -> list[list[int]]:
    _check(n)
    out: list[list[int]] = []
    full = (1 << n) - 1
    board: list[int] = []

    def place(cols: int, d1: int, d2: int) -> None:
        if cols == full:
            out.append(board[:])
            return
        avail = ~(cols | d1 | d2) & full
        while avail:
            bit = avail & -avail                       # lowest set bit
            avail ^= bit
            board.append(bit.bit_length() - 1)
            place(cols | bit, ((d1 | bit) << 1) & full, (d2 | bit) >> 1)   # diagonals shift one column per row
            board.pop()
    place(0, 0, 0)
    return out


def count_bitmask(n: int) -> int:
    _check(n)
    full = (1 << n) - 1

    def go(cols: int, d1: int, d2: int) -> int:
        if cols == full:
            return 1
        total, avail = 0, ~(cols | d1 | d2) & full
        while avail:
            bit = avail & -avail
            avail ^= bit
            total += go(cols | bit, ((d1 | bit) << 1) & full, (d2 | bit) >> 1)
        return total
    return go(0, 0, 0)


def count_symmetric(n: int) -> int:
    """Mirror symmetry: solutions with row-0 queen in column c mirror to column n-1-c, so count c < n/2 and double;
    for odd n the middle column is counted once. Needs n >= 1 (n == 0 has the single empty solution)."""
    _check(n)
    if n == 0:
        return 1
    full = (1 << n) - 1

    def go(cols: int, d1: int, d2: int) -> int:
        if cols == full:
            return 1
        total, avail = 0, ~(cols | d1 | d2) & full
        while avail:
            bit = avail & -avail
            avail ^= bit
            total += go(cols | bit, ((d1 | bit) << 1) & full, (d2 | bit) >> 1)
        return total

    def first(bit: int) -> int:
        return go(bit, (bit << 1) & full, bit >> 1)
    total = sum(first(1 << c) for c in range(n // 2)) * 2
    if n % 2:
        total += first(1 << (n // 2))
    return total


def render(board: list[int]) -> str:
    n = len(board)
    return "\n".join("".join("Q " if c == col else ". " for c in range(n)).rstrip() for col in board)


def is_valid(board: list[int]) -> bool:
    n = len(board)
    if sorted(board) != list(range(n)):
        return False
    return all(abs(board[i] - board[j]) != j - i for i in range(n) for j in range(i + 1, n))


def iter_solutions(n: int) -> Iterator[list[int]]:
    yield from solve_bitmask(n)
