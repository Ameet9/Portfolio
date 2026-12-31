"""2D Fenwick tree (binary indexed tree): point update and rectangle-sum query, both O(log R * log C).

Compared with a 2D prefix-sum table (O(1) query but O(R*C) rebuild per update) and a naive scan (O(R*C) query).
"""
from __future__ import annotations

from collections.abc import Sequence


class Fenwick2D:
    def __init__(self, rows: int, cols: int) -> None:
        if rows < 0 or cols < 0:
            raise ValueError("dimensions must be >= 0")
        self.rows, self.cols = rows, cols
        self._tree = [[0] * (cols + 1) for _ in range(rows + 1)]
        self._vals = [[0] * cols for _ in range(rows)]  # needed so `set` can compute deltas

    @classmethod
    def from_grid(cls, grid: Sequence[Sequence[int]]) -> "Fenwick2D":
        rows = len(grid)
        cols = len(grid[0]) if rows else 0
        if any(len(r) != cols for r in grid):
            raise ValueError("grid must be rectangular")
        f = cls(rows, cols)
        for r in range(rows):
            for c in range(cols):
                f._vals[r][c] = grid[r][c]
                f._tree[r + 1][c + 1] += grid[r][c]
        # O(R*C) build: push each cell's partial sum to its parent in both dimensions
        for i in range(1, rows + 1):
            pj = i + (i & -i)
            for j in range(1, cols + 1):
                qj = j + (j & -j)
                if qj <= cols:
                    f._tree[i][qj] += f._tree[i][j]
        for i in range(1, rows + 1):
            pi = i + (i & -i)
            if pi <= rows:
                for j in range(1, cols + 1):
                    f._tree[pi][j] += f._tree[i][j]
        return f

    def _check(self, r: int, c: int) -> None:
        if not (0 <= r < self.rows and 0 <= c < self.cols):
            raise IndexError(f"cell ({r}, {c}) out of range for {self.rows}x{self.cols}")

    def add(self, r: int, c: int, delta: int) -> None:
        self._check(r, c)
        self._vals[r][c] += delta
        i = r + 1
        while i <= self.rows:
            j = c + 1
            while j <= self.cols:
                self._tree[i][j] += delta
                j += j & -j
            i += i & -i

    def set(self, r: int, c: int, value: int) -> None:
        self._check(r, c)
        self.add(r, c, value - self._vals[r][c])

    def get(self, r: int, c: int) -> int:
        self._check(r, c)
        return self._vals[r][c]

    def _prefix(self, r: int, c: int) -> int:
        """Sum of cells [0, r) x [0, c)."""
        total = 0
        i = r
        while i > 0:
            j = c
            while j > 0:
                total += self._tree[i][j]
                j -= j & -j
            i -= i & -i
        return total

    def rect_sum(self, r1: int, c1: int, r2: int, c2: int) -> int:
        """Inclusive rectangle sum with corners (r1, c1) and (r2, c2)."""
        if r1 > r2 or c1 > c2:
            raise ValueError("corners must satisfy r1 <= r2 and c1 <= c2")
        self._check(r1, c1)
        self._check(r2, c2)
        return self._prefix(r2 + 1, c2 + 1) - self._prefix(r1, c2 + 1) - self._prefix(r2 + 1, c1) + self._prefix(r1, c1)


class NaiveGrid:
    """Reference implementation used as the test oracle and in the benchmark."""

    def __init__(self, grid: Sequence[Sequence[int]]) -> None:
        self.g = [list(r) for r in grid]

    def set(self, r: int, c: int, v: int) -> None:
        self.g[r][c] = v

    def rect_sum(self, r1: int, c1: int, r2: int, c2: int) -> int:
        return sum(self.g[r][c] for r in range(r1, r2 + 1) for c in range(c1, c2 + 1))
