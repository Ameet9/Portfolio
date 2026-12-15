"""Compass: grid pathfinding with BFS, Dijkstra and A*, instrumented to count expansions."""
from __future__ import annotations

import heapq
from collections import deque
from dataclasses import dataclass, field
from typing import Callable, Iterator

Cell = tuple[int, int]
Grid = list[list[int]]  # 0 open, 1 wall; any other int n >= 1 handled via `costs` below
Heuristic = Callable[[Cell, Cell], float]


@dataclass
class Result:
    path: list[Cell]
    cost: float
    expanded: int
    explored: set[Cell] = field(default_factory=set)

    @property
    def found(self) -> bool:
        return bool(self.path)


def manhattan(a: Cell, b: Cell) -> float:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def zero(_a: Cell, _b: Cell) -> float:
    return 0


def neighbors(grid: Grid, cell: Cell) -> Iterator[Cell]:
    r, c = cell
    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]) and grid[nr][nc] != 1:
            yield nr, nc


def _validate(grid: Grid, start: Cell, goal: Cell) -> None:
    if not grid or not grid[0]:
        raise ValueError("grid must be non-empty")
    if any(len(row) != len(grid[0]) for row in grid):
        raise ValueError("grid must be rectangular")
    for name, (r, c) in (("start", start), ("goal", goal)):
        if not (0 <= r < len(grid) and 0 <= c < len(grid[0])):
            raise ValueError(f"{name} is outside the grid")
        if grid[r][c] == 1:
            raise ValueError(f"{name} is on a wall")


def _step_cost(grid: Grid, cell: Cell, weighted: bool) -> int:
    """Entering a cell costs 1, or its value if weighted (0 = open = 1, n>=2 = swamp)."""
    return max(grid[cell[0]][cell[1]], 1) if weighted else 1


def _reconstruct(came_from: dict[Cell, Cell], goal: Cell) -> list[Cell]:
    path = [goal]
    while path[-1] in came_from:
        path.append(came_from[path[-1]])
    return path[::-1]


def bfs(grid: Grid, start: Cell, goal: Cell) -> Result:
    """Unweighted shortest path; the trusted baseline."""
    _validate(grid, start, goal)
    came_from: dict[Cell, Cell] = {}
    seen = {start}
    queue = deque([start])
    expanded = 0
    explored: set[Cell] = set()
    while queue:
        cur = queue.popleft()
        expanded += 1
        explored.add(cur)
        if cur == goal:
            path = _reconstruct(came_from, goal)
            return Result(path, len(path) - 1, expanded, explored)
        for nxt in neighbors(grid, cur):
            if nxt not in seen:
                seen.add(nxt)
                came_from[nxt] = cur
                queue.append(nxt)
    return Result([], float("inf"), expanded, explored)


def astar(grid: Grid, start: Cell, goal: Cell, h: Heuristic = manhattan, weighted: bool = False) -> Result:
    """A*: pop lowest f = g + h. With h == 0 this is exactly Dijkstra."""
    _validate(grid, start, goal)
    g = {start: 0}
    came_from: dict[Cell, Cell] = {}
    tie = 0  # FIFO among equal (f, h); the h tie-break prefers nodes nearer the goal
    heap: list[tuple[float, float, int, Cell]] = [(h(start, goal), h(start, goal), tie, start)]
    closed: set[Cell] = set()
    expanded = 0
    while heap:
        _, _, _, cur = heapq.heappop(heap)
        if cur in closed:
            continue  # stale entry: a cheaper route to cur was already expanded
        closed.add(cur)
        expanded += 1
        if cur == goal:
            return Result(_reconstruct(came_from, goal), g[goal], expanded, closed)
        for nxt in neighbors(grid, cur):
            cand = g[cur] + _step_cost(grid, nxt, weighted)
            if cand < g.get(nxt, float("inf")):
                g[nxt] = cand
                came_from[nxt] = cur
                tie += 1
                hn = h(nxt, goal)
                heapq.heappush(heap, (cand + hn, hn, tie, nxt))
    return Result([], float("inf"), expanded, closed)


def dijkstra(grid: Grid, start: Cell, goal: Cell, weighted: bool = False) -> Result:
    return astar(grid, start, goal, h=zero, weighted=weighted)


def parse_maze(text: str) -> tuple[Grid, Cell, Cell]:
    """'#' wall, '.' open, 'S' start, 'G' goal, digits 2-9 weighted terrain."""
    grid: Grid = []
    start = goal = None
    for r, line in enumerate(text.strip("\n").splitlines()):
        row = []
        for c, ch in enumerate(line):
            if ch == "#":
                row.append(1)
            elif ch in ".SG":
                row.append(0)
                if ch == "S":
                    start = (r, c)
                elif ch == "G":
                    goal = (r, c)
            elif ch.isdigit() and ch not in "01":
                row.append(int(ch))
            else:
                raise ValueError(f"bad maze character {ch!r} at {(r, c)}")
        grid.append(row)
    if start is None or goal is None:
        raise ValueError("maze needs S and G")
    return grid, start, goal


def render(grid: Grid, start: Cell, goal: Cell, result: Result) -> str:
    """'*' path, 'o' explored but not on path, '#' wall."""
    on_path = set(result.path)
    lines = []
    for r, row in enumerate(grid):
        out = []
        for c, v in enumerate(row):
            cell = (r, c)
            if cell == start:
                out.append("S")
            elif cell == goal:
                out.append("G")
            elif v == 1:
                out.append("#")
            elif cell in on_path:
                out.append("*")
            elif cell in result.explored:
                out.append("o")
            else:
                out.append(str(v) if v > 1 else ".")
        lines.append("".join(out))
    return "\n".join(lines)


def open_grid(size: int) -> Grid:
    return [[0] * size for _ in range(size)]


def compare(grid: Grid, start: Cell, goal: Cell, show: bool = False) -> dict[str, Result]:
    results = {
        "BFS": bfs(grid, start, goal),
        "Dijkstra": dijkstra(grid, start, goal),
        "A* (manhattan)": astar(grid, start, goal),
    }
    print(f"{'algorithm':<16}{'cost':>6}{'expanded':>10}")
    for name, res in results.items():
        print(f"{name:<16}{res.cost:>6}{res.expanded:>10}")
    if show:
        for name, res in results.items():
            print(f"\n{name}\n{render(grid, start, goal, res)}")
    return results


DEMO = """
S.........
.########.
.#......#.
.#.####.#.
.#.#..#.#.
.#.#.G....
.#.####.#.
.#......#.
.########.
..........
"""

if __name__ == "__main__":
    import sys

    g, s, t = parse_maze(DEMO)
    compare(g, s, t, show="--show" in sys.argv)
    big = open_grid(50)
    print("\n50x50 open grid, corner to centre-ish goal")
    compare(big, (0, 0), (25, 40))
