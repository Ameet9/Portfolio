import itertools
import random

import pytest

from conflictmap import adjacency, is_bipartite_dsu, is_valid_coloring, two_color_bfs, two_color_dfs


def all_three(nodes, edges):
    nodes = list(nodes)
    adj = adjacency(nodes, edges)
    b, d = two_color_bfs(adj), two_color_dfs(adj)
    u = is_bipartite_dsu(nodes, edges)
    assert (b is not None) == (d is not None) == u
    for c in (b, d):
        if c is not None:
            assert is_valid_coloring(adj, c)
    return u


def test_even_cycle_is_bipartite():
    assert all_three(range(4), [(0, 1), (1, 2), (2, 3), (3, 0)])


def test_triangle_and_pentagon_are_not():
    assert not all_three(range(3), [(0, 1), (1, 2), (2, 0)])
    assert not all_three(range(5), [(i, (i + 1) % 5) for i in range(5)])


def test_bad_component_after_a_good_one_is_found():
    assert not all_three(range(6), [(0, 1), (3, 4), (4, 5), (5, 3)])


def test_disconnected_good_graph_with_isolated_nodes():
    assert all_three(range(7), [(0, 1), (2, 3)])


def test_self_loop_is_never_bipartite():
    assert not all_three(range(2), [(0, 0)])


def test_no_edges_and_no_nodes():
    assert all_three([], [])
    assert all_three(range(3), [])


def test_tree_and_complete_bipartite_and_k4():
    assert all_three(range(7), [(0, 1), (0, 2), (1, 3), (1, 4), (2, 5), (2, 6)])
    assert all_three(range(6), [(a, b) for a in range(3) for b in range(3, 6)])
    assert not all_three(range(4), list(itertools.combinations(range(4), 2)))


def test_string_nodes_and_duplicate_edges():
    assert all_three(["math", "art", "bio"], [("math", "art"), ("art", "math"), ("math", "art"), ("art", "bio")])


def test_unknown_node_rejected():
    with pytest.raises(ValueError):
        adjacency([1, 2], [(1, 3)])
    with pytest.raises(ValueError):
        is_bipartite_dsu([1, 2], [(1, 3)])


def test_long_path_is_handled_iteratively():
    n = 50_000
    assert all_three(range(n), [(i, i + 1) for i in range(n - 1)])


def test_coloring_checker_rejects_bad_colorings():
    adj = adjacency(range(2), [(0, 1)])
    assert not is_valid_coloring(adj, {0: 0, 1: 0})
    assert not is_valid_coloring(adj, {0: 0})


def brute(n, edges):
    return any(all(((m >> u) & 1) != ((m >> v) & 1) for u, v in edges) for m in range(1 << n))


@pytest.mark.parametrize("seed", range(150))
def test_agrees_with_exhaustive_two_coloring(seed):
    rng = random.Random(seed)
    n = rng.randint(1, 8)
    edges = [(rng.randrange(n), rng.randrange(n)) for _ in range(rng.randint(0, 10))]
    assert all_three(range(n), edges) == brute(n, edges)
