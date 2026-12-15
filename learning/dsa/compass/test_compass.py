import random

import pytest

from compass import astar, bfs, dijkstra, manhattan, open_grid, parse_maze, render, zero, compare, DEMO

SIMPLE = """
S..#
.#.#
.#..
...G
"""


def rand_grid(rng, n, density):
    g = [[1 if rng.random() < density else 0 for _ in range(n)] for _ in range(n)]
    g[0][0] = g[n - 1][n - 1] = 0
    return g


def test_simple_maze_hand_verified():
    g, s, t = parse_maze(SIMPLE)
    r = astar(g, s, t)
    assert r.cost == 6 and r.path[0] == s and r.path[-1] == t


def test_start_equals_goal():
    r = astar(open_grid(3), (1, 1), (1, 1))
    assert r.path == [(1, 1)] and r.cost == 0 and r.expanded == 1


def test_unreachable_goal():
    g = [[0, 1, 0], [0, 1, 0], [0, 1, 0]]
    for fn in (bfs, astar, dijkstra):
        r = fn(g, (0, 0), (0, 2))
        assert not r.found and r.cost == float("inf")


def test_path_is_contiguous_and_avoids_walls():
    g, s, t = parse_maze(DEMO)
    r = astar(g, s, t)
    for a, b in zip(r.path, r.path[1:]):
        assert manhattan(a, b) == 1
    assert all(g[r_][c] != 1 for r_, c in r.path)


def test_all_algorithms_agree_with_bfs_on_random_mazes():
    rng = random.Random(7)
    for _ in range(150):
        g = rand_grid(rng, rng.randint(2, 12), rng.random() * 0.4)
        n = len(g)
        b, d, a = bfs(g, (0, 0), (n - 1, n - 1)), dijkstra(g, (0, 0), (n - 1, n - 1)), astar(g, (0, 0), (n - 1, n - 1))
        assert b.cost == d.cost == a.cost


def test_astar_expands_fewer_nodes_than_dijkstra_on_open_grid():
    g = open_grid(40)
    a = astar(g, (0, 0), (20, 30))
    d = dijkstra(g, (0, 0), (20, 30))
    assert a.cost == d.cost == 50
    assert a.expanded < d.expanded / 5


def test_zero_heuristic_is_dijkstra():
    g = rand_grid(random.Random(1), 10, 0.2)
    a = astar(g, (0, 0), (9, 9), h=zero)
    d = dijkstra(g, (0, 0), (9, 9))
    assert (a.cost, a.expanded) == (d.cost, d.expanded)


def test_weighted_terrain_prefers_detour_around_swamp():
    g, s, t = parse_maze("S999G\n.....")
    r = astar(g, s, t, weighted=True)
    assert r.cost == 6 and all(c[0] == 1 or c in (s, t) for c in r.path)
    assert astar(g, s, t, weighted=True).cost == dijkstra(g, s, t, weighted=True).cost


def test_inadmissible_heuristic_can_return_suboptimal_path():
    # Open row at the top is the shortest route; the heuristic x10 greedily rushes into a
    # costly swamp-free but longer detour on at least one random maze.
    rng = random.Random(3)
    worse = 0
    for _ in range(200):
        g = rand_grid(rng, 10, 0.3)
        opt = bfs(g, (0, 0), (9, 9))
        bad = astar(g, (0, 0), (9, 9), h=lambda a, b: 10 * manhattan(a, b))
        assert bad.found == opt.found
        if opt.found:
            assert bad.cost >= opt.cost
            worse += bad.cost > opt.cost
    assert worse > 0


@pytest.mark.parametrize("grid,start,goal", [([], (0, 0), (0, 0)), ([[0]], (0, 0), (1, 1)), ([[1, 0]], (0, 0), (0, 1)), ([[0, 0], [0]], (0, 0), (0, 1))])
def test_validation(grid, start, goal):
    with pytest.raises(ValueError):
        astar(grid, start, goal)


def test_parse_errors():
    with pytest.raises(ValueError):
        parse_maze("S.x")
    with pytest.raises(ValueError):
        parse_maze("S..")


def test_render_marks_path_and_explored():
    g, s, t = parse_maze(SIMPLE)
    out = render(g, s, t, bfs(g, s, t))
    assert out.count("S") == 1 and out.count("G") == 1 and "*" in out


def test_compare_prints_table(capsys):
    compare(*parse_maze(DEMO))
    assert "A* (manhattan)" in capsys.readouterr().out
