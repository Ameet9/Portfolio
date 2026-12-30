import random

import pytest

from floyd import INF, NegativeCycleError, bellman_ford, build_matrix, dijkstra_all_pairs, floyd_warshall


def path_cost(edges, path):
    best = {}
    for u, v, w in edges:
        best[(u, v)] = min(best.get((u, v), INF), w)
    return sum(best[(a, b)] for a, b in zip(path, path[1:]))


def test_small_known_answer_and_path():
    edges = [(0, 1, 4), (0, 2, 1), (2, 1, 2), (1, 3, 1), (2, 3, 5)]
    r = floyd_warshall(4, edges)
    assert r.dist[0][3] == 4 and r.path(0, 3) == [0, 2, 1, 3]
    assert r.dist[3][0] == INF and r.path(3, 0) is None
    assert r.path(2, 2) == [2] and r.dist[2][2] == 0


def test_base_case_has_direct_edges_zero_diagonal_and_inf():
    d, n = build_matrix(3, [(0, 1, 7)])
    assert d == [[0, 7, INF], [INF, 0, INF], [INF, INF, 0]] and n[0][1] == 1 and n[0][2] is None


def test_parallel_links_keep_the_cheapest():
    assert floyd_warshall(2, [(0, 1, 9), (0, 1, 3), (0, 1, 5)]).dist[0][1] == 3


def test_positive_self_loop_is_ignored_negative_self_loop_is_a_negative_cycle():
    assert not floyd_warshall(2, [(0, 0, 5), (0, 1, 1)]).has_negative_cycle
    r = floyd_warshall(2, [(0, 0, -1), (0, 1, 1)])
    assert r.has_negative_cycle and r.on_cycle == {0}


def test_negative_edges_without_a_cycle_work_where_dijkstra_cannot():
    edges = [(0, 1, 4), (1, 2, -3), (0, 2, 2)]
    assert floyd_warshall(3, edges).dist[0][2] == 1
    with pytest.raises(ValueError):
        dijkstra_all_pairs(3, edges)


def test_negative_cycle_is_detected_and_only_affected_pairs_are_undefined():
    edges = [(0, 1, 1), (1, 2, -3), (2, 1, 1), (2, 3, 1), (4, 0, 1)]   # 1<->2 cycle costs -2
    r = floyd_warshall(5, edges)
    assert r.has_negative_cycle and r.on_cycle == {1, 2}
    assert r.dist[1][1] < 0
    with pytest.raises(NegativeCycleError):
        r.path(0, 3)                                                    # 0 -> (cycle) -> 3 is unbounded
    with pytest.raises(NegativeCycleError):
        r.path(4, 2)
    assert r.path(3, 3) == [3] and r.path(3, 0) is None                 # unaffected / unreachable pairs still answer
    assert r.path(0, 0) == [0]


def test_matches_bellman_ford_on_random_graphs_with_negative_weights():
    rnd = random.Random(2)
    checked = cyc = 0
    for _ in range(400):
        n = rnd.randint(1, 8)
        edges = [(rnd.randrange(n), rnd.randrange(n), rnd.randint(-4, 12)) for _ in range(rnd.randint(0, 18))]
        r = floyd_warshall(n, edges)
        for s in range(n):
            ref = bellman_ford(n, edges, s)
            if ref is None:                                             # a negative cycle is reachable from s
                cyc += 1
                assert any((s, j) in r.undefined for j in range(n)), (n, edges, s)
                continue
            checked += 1
            assert [r.dist[s][j] for j in range(n)] == ref, (n, edges, s)
            assert not any((s, j) in r.undefined for j in range(n))
    assert checked > 500 and cyc > 50                                    # both branches were really exercised


def test_every_reconstructed_path_has_exactly_the_reported_cost():
    rnd = random.Random(9)
    for _ in range(200):
        n = rnd.randint(2, 9)
        edges = [(rnd.randrange(n), rnd.randrange(n), rnd.randint(-2, 20)) for _ in range(rnd.randint(1, 25))]
        r = floyd_warshall(n, edges)
        if r.has_negative_cycle:
            continue
        for u in range(n):
            for v in range(n):
                p = r.path(u, v)
                if p is None:
                    assert r.dist[u][v] == INF
                else:
                    assert p[0] == u and p[-1] == v and len(set(p)) == len(p)      # simple path
                    assert path_cost(edges, p) == r.dist[u][v]


def test_matches_dijkstra_all_pairs_on_non_negative_graphs():
    rnd = random.Random(4)
    for _ in range(100):
        n = rnd.randint(2, 12)
        edges = [(rnd.randrange(n), rnd.randrange(n), rnd.randint(0, 30)) for _ in range(rnd.randint(0, 40))]
        assert floyd_warshall(n, edges).dist == dijkstra_all_pairs(n, edges)


def test_k_must_be_the_outer_loop():
    """The classic mistake: moving k innermost gives wrong answers. This test pins down why k is outermost."""
    def wrong(n, edges):
        d, _ = build_matrix(n, edges)
        for i in range(n):
            for j in range(n):
                for k in range(n):                                       # k innermost: WRONG
                    d[i][j] = min(d[i][j], d[i][k] + d[k][j])
        return d
    edges = [(2, 4, 6), (3, 0, 6), (4, 3, 7)]            # found by search: 2->4->3->0 needs waypoints 4 then 3
    assert floyd_warshall(5, edges).dist[2][0] == 19
    assert wrong(5, edges)[2][0] == INF                  # k innermost cannot chain two waypoints in one sweep


def test_input_validation():
    for bad in ([(0, 5, 1)], [(-1, 0, 1)], [(0, 1, float("nan"))], [(0, 1, INF)], [(0, 1, "3")], [(0, 1, True)]):
        with pytest.raises(ValueError):
            floyd_warshall(2, bad)                                       # type: ignore[arg-type]
    with pytest.raises(ValueError):
        floyd_warshall(-1, [])
    assert floyd_warshall(0, []).dist == []
    with pytest.raises(IndexError):
        floyd_warshall(2, []).path(0, 2)
