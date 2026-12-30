import random
import time

import pytest

from cli import parse
from netguard import (analyze, brute_articulation_points, brute_bridges, find_articulation_points, find_bridges, norm)


def test_leetcode_1192_example():
    assert norm(find_bridges([(0, 1), (1, 2), (2, 0), (1, 3)])) == {frozenset((1, 3))}


def test_cycle_has_no_bridges_and_no_cut_vertices():
    ring = [(i, (i + 1) % 6) for i in range(6)]
    assert analyze(ring) == ([], set())


def test_every_edge_of_a_tree_is_a_bridge_and_inner_nodes_are_cut_vertices():
    path = [(0, 1), (1, 2), (2, 3), (3, 4)]
    assert norm(find_bridges(path)) == norm(path)
    assert find_articulation_points(path) == {1, 2, 3}
    star = [(0, i) for i in range(1, 6)]
    assert norm(find_bridges(star)) == norm(star) and find_articulation_points(star) == {0}


def test_parallel_links_are_not_a_single_point_of_failure():
    assert find_bridges([("a", "b"), ("a", "b")]) == []           # the "skip parent vertex" bug would report it
    assert norm(find_bridges([("a", "b"), ("a", "b"), ("b", "c")])) == {frozenset("bc")}
    assert find_articulation_points([("a", "b"), ("a", "b"), ("b", "c")]) == {"b"}


def test_self_loops_and_duplicate_reversed_edges():
    assert find_bridges([(1, 1), (1, 2), (2, 2)]) == [(1, 2)]
    assert find_bridges([(1, 2), (2, 1)]) == []


def test_disconnected_graph_and_isolated_nodes():
    edges = [(0, 1), (1, 2), (2, 0), (5, 6)]
    assert norm(find_bridges(edges, nodes=[9])) == {frozenset((5, 6))}
    assert find_articulation_points(edges, nodes=[9]) == set()
    assert analyze([]) == ([], set())


def test_dfs_root_is_a_cut_vertex_only_with_two_dfs_children():
    assert find_articulation_points([(0, 1), (0, 2)]) == {0}       # root with two subtrees
    assert find_articulation_points([(0, 1), (1, 2), (2, 0)]) == set()   # root with one DFS child


def test_cut_vertex_uses_ge_not_gt():
    # triangle 0-1-2 with 1 also holding a triangle 1-3-4: low[child] == disc[1] for both children
    edges = [(0, 1), (1, 2), (2, 0), (1, 3), (3, 4), (4, 1)]
    assert find_bridges(edges) == []                                # no bridges...
    assert find_articulation_points(edges) == {1}                   # ...but 1 is still critical


def test_low_values_hand_trace():
    # 0-1, 1-2, 2-0 (cycle), 2-3 (tail). Expected: disc 0,1,2,3 ; low[0..2]=0 ; low[3]=3 ; only 2-3 is a bridge
    assert norm(find_bridges([(0, 1), (1, 2), (2, 0), (2, 3)])) == {frozenset((2, 3))}


def test_matches_brute_force_on_hundreds_of_random_graphs():
    rnd = random.Random(1)
    for _ in range(600):
        n = rnd.randint(1, 9)
        m = rnd.randint(0, 14)
        edges = [(rnd.randrange(n), rnd.randrange(n)) for _ in range(m)]       # includes loops and duplicates
        nodes = range(n)
        got_b, got_c = analyze(edges, nodes)
        assert norm(got_b) == norm(brute_bridges(edges, nodes)), edges
        assert got_c == brute_articulation_points(edges, nodes), edges
        assert len(got_b) == len({frozenset(e) for e in got_b})               # no edge reported twice


def test_100k_server_chain_does_not_hit_the_recursion_limit():
    n = 100_000
    bridges, cut = analyze([(i, i + 1) for i in range(n - 1)])
    assert len(bridges) == n - 1 and len(cut) == n - 2


def test_linear_time_roughly():
    def t(n):
        edges = [(i, i + 1) for i in range(n)] + [(i, (i * 7) % n) for i in range(n)]
        s = time.perf_counter(); analyze(edges); return time.perf_counter() - s
    t(1000)
    small, big = t(20_000), t(80_000)
    assert big < small * 12                      # 4x the input, well under quadratic (16x) growth


def test_string_and_tuple_node_names():
    assert norm(find_bridges([("a", "b"), (("x", 1), "a")])) == {frozenset(("a", "b")), frozenset((("x", 1), "a"))}


def test_cli_parser():
    assert parse("a b\n# c\n\n  c d  # trailing\n") == [("a", "b"), ("c", "d")]
    with pytest.raises(ValueError):
        parse("a b c")
