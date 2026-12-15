"""Grid shortest path: Dijkstra vs A* (Manhattan heuristic), 4-directional moves, unit cost.

Grid: list of rows, 0 = open, 1 = wall. Cells are (row, col).
Both searches return a SearchResult with the path and how many cells were EXPANDED
(popped from the heap and finalised), which is the fair measure of work.
"""
from __future__ import annotations

import heapq
from dataclasses import dataclass, field
from typing import Callable, Optional

Cell = tuple[int, int]
Grid = list[list[int]]
Heuristic = Callable[[Cell, Cell], int]


@dataclass
class SearchResult:
    path: Optional[list[Cell]]            # start..goal inclusive, or None if unreachable
    expanded: list[Cell] = field(default_factory=list)

    @property
    def cost(self) -> Optional[int]:
        return None if self.path is None else len(self.path) - 1


def manhattan(a: Cell, b: Cell) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def zero(a: Cell, b: Cell) -> int:
    return 0


def validate(grid: Grid, start: Cell, goal: Cell) -> None:
    if not grid or not grid[0] or any(len(r) != len(grid[0]) for r in grid):
        raise ValueError("grid must be a non-empty rectangle")
    for name, (r, c) in (("start", start), ("goal", goal)):
        if not (0 <= r < len(grid) and 0 <= c < len(grid[0])):
            raise ValueError(f"{name} {(r, c)} is outside the grid")
        if grid[r][c] == 1:
            raise ValueError(f"{name} {(r, c)} is a wall")


def neighbors(grid: Grid, cell: Cell):
    r, c = cell
    for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]) and grid[nr][nc] == 0:
            yield nr, nc


def search(grid: Grid, start: Cell, goal: Cell, h: Heuristic) -> SearchResult:
    """Best-first search ordered by g + h(cell). With h = 0 this IS Dijkstra; with an
    admissible h it is A*. One function on purpose: the heuristic is the only difference."""
    validate(grid, start, goal)
    best_g: dict[Cell, int] = {start: 0}
    parent: dict[Cell, Cell] = {}
    closed: set[Cell] = set()
    expanded: list[Cell] = []
    tie = 0  # heap tiebreak so cells are never compared
    heap = [(h(start, goal), h(start, goal), tie, start)]
    while heap:
        _, _, _, cell = heapq.heappop(heap)
        if cell in closed:               # stale duplicate (lazy deletion instead of decrease-key)
            continue
        closed.add(cell)
        expanded.append(cell)
        if cell == goal:
            path = [cell]
            while path[-1] != start:
                path.append(parent[path[-1]])
            return SearchResult(path[::-1], expanded)
        g = best_g[cell]
        for nb in neighbors(grid, cell):
            if nb not in closed and g + 1 < best_g.get(nb, 1 << 60):
                best_g[nb] = g + 1
                parent[nb] = cell
                tie += 1
                hn = h(nb, goal)
                # on equal f prefer smaller h (closer to goal): fewer wasted expansions
                heapq.heappush(heap, (g + 1 + hn, hn, tie, nb))
    return SearchResult(None, expanded)


def dijkstra(grid: Grid, start: Cell, goal: Cell) -> SearchResult:
    return search(grid, start, goal, zero)


def astar(grid: Grid, start: Cell, goal: Cell) -> SearchResult:
    return search(grid, start, goal, manhattan)


def render(grid: Grid, start: Cell, goal: Cell, res: SearchResult) -> str:
    """# wall, . unexplored, o explored, * path, S start, G goal."""
    explored = set(res.expanded)
    on_path = set(res.path or [])
    rows = []
    for r, row in enumerate(grid):
        line = []
        for c, v in enumerate(row):
            cell = (r, c)
            line.append("S" if cell == start else "G" if cell == goal else "#" if v else
                        "*" if cell in on_path else "o" if cell in explored else ".")
        rows.append("".join(line))
    return "\n".join(rows)
