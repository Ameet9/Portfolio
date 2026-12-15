import random
from collections import deque

import pytest

from astar import astar, dijkstra, manhattan, neighbors, render, search, SearchResult


def bfs_len(grid, s, g):
    q, seen = deque([(s, 0)]), {s}
    while q:
        c, d = q.popleft()
        if c == g:
            return d
        for n in neighbors(grid, c):
            if n not in seen:
                seen.add(n)
                q.append((n, d + 1))
    return None


def rand_grid(rng, n, p):
    g = [[1 if rng.random() < p else 0 for _ in range(n)] for _ in range(n)]
    g[0][0] = g[n - 1][n - 1] = 0
    return g


def valid_path(grid, path, s, g):
    return (path[0] == s and path[-1] == g and all(grid[r][c] == 0 for r, c in path)
            and all(manhattan(a, b) == 1 for a, b in zip(path, path[1:])))


def test_open_grid_cost_is_manhattan():
    grid = [[0] * 5 for _ in range(5)]
    for f in (dijkstra, astar):
        r = f(grid, (0, 0), (4, 4))
        assert r.cost == 8 and valid_path(grid, r.path, (0, 0), (4, 4))


def test_start_equals_goal():
    r = astar([[0]], (0, 0), (0, 0))
    assert r.path == [(0, 0)] and r.cost == 0 and len(r.expanded) == 1


def test_detours_around_wall():
    grid = [[0, 1, 0],
            [0, 1, 0],
            [0, 0, 0]]
    assert astar(grid, (0, 0), (0, 2)).cost == 6 == dijkstra(grid, (0, 0), (0, 2)).cost


def test_unreachable_returns_none_after_exhausting_reachable_cells():
    grid = [[0, 1, 0]]
    for f in (dijkstra, astar):
        r = f(grid, (0, 0), (0, 2))
        assert r.path is None and r.cost is None and r.expanded == [(0, 0)]


@pytest.mark.parametrize("bad", [
    ([], (0, 0), (0, 0)),
    ([[0, 0], [0]], (0, 0), (0, 0)),
    ([[0]], (1, 0), (0, 0)),
    ([[0]], (0, 0), (0, -1)),
    ([[1, 0]], (0, 0), (0, 1)),
    ([[0, 1]], (0, 0), (0, 1)),
])
def test_invalid_input_raises(bad):
    with pytest.raises(ValueError):
        astar(*bad)


def test_astar_and_dijkstra_agree_with_bfs_on_random_grids():
    rng = random.Random(11)
    for _ in range(300):
        n = rng.randint(2, 14)
        grid = rand_grid(rng, n, rng.choice([0.1, 0.3, 0.45]))
        s, g = (0, 0), (n - 1, n - 1)
        want = bfs_len(grid, s, g)
        d, a = dijkstra(grid, s, g), astar(grid, s, g)
        assert d.cost == want and a.cost == want          # optimality, incl. unreachable
        if want is not None:
            assert valid_path(grid, a.path, s, g) and valid_path(grid, d.path, s, g)


def test_astar_never_expands_more_than_dijkstra_on_average_and_much_less_on_open_grid():
    open_grid = [[0] * 60 for _ in range(60)]
    d, a = dijkstra(open_grid, (30, 5), (30, 55)), astar(open_grid, (30, 5), (30, 55))
    assert len(a.expanded) < len(d.expanded) / 10
    rng = random.Random(3)
    td = ta = 0
    for _ in range(100):
        grid = rand_grid(rng, 20, 0.25)
        d, a = dijkstra(grid, (0, 0), (19, 19)), astar(grid, (0, 0), (19, 19))
        td, ta = td + len(d.expanded), ta + len(a.expanded)
    assert ta < td


def test_manhattan_is_admissible_on_random_grids():
    """h(cell) <= true remaining distance, for every reachable cell."""
    rng = random.Random(7)
    for _ in range(40):
        n = 10
        grid = rand_grid(rng, n, 0.3)
        goal = (n - 1, n - 1)
        for r in range(n):
            for c in range(n):
                true = bfs_len(grid, (r, c), goal) if grid[r][c] == 0 else None
                if true is not None:
                    assert manhattan((r, c), goal) <= true


def test_overestimating_heuristic_returns_a_longer_path():
    """Why admissibility matters: a heuristic 10x too large makes A* greedy and suboptimal."""
    grid = [[0, 0, 0, 1, 0, 0, 0, 0], [1, 1, 0, 0, 0, 1, 0, 0], [1, 0, 0, 1, 1, 0, 0, 0],
            [1, 0, 1, 1, 0, 0, 1, 1], [1, 0, 1, 1, 0, 0, 0, 1], [0, 0, 1, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 1, 0, 0, 0]]
    s, g = (0, 0), (7, 7)
    assert search(grid, s, g, manhattan).cost == 16
    assert search(grid, s, g, lambda a, b: 10 * manhattan(a, b)).cost == 18


def test_render_marks_path_walls_and_endpoints():
    grid = [[0, 1], [0, 0]]
    out = render(grid, (0, 0), (1, 1), astar(grid, (0, 0), (1, 1))).splitlines()
    assert out == ["S#", "*G"]
