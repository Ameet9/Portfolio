import random

import pytest

from netlay import Disconnected, kruskal, prim_dense, prim_heap


def rand_graph(rng, n, extra):
    edges = [(i, rng.randrange(i), rng.randint(1, 50)) for i in range(1, n)]  # connected skeleton
    for _ in range(extra):
        edges.append((rng.randrange(n), rng.randrange(n), rng.randint(1, 50)))
    return edges


def is_spanning_tree(n, tree):
    if len(tree) != n - 1:
        return False
    parent = list(range(n))
    def find(x):
        while parent[x] != x:
            x = parent[x]
        return x
    for u, v, _ in tree:
        a, b = find(u), find(v)
        if a == b:
            return False
        parent[a] = b
    return True


@pytest.mark.parametrize("fn", [prim_heap, prim_dense])
def test_small_known_graph(fn):
    edges = [(0, 1, 4), (0, 2, 1), (2, 1, 2), (1, 3, 5), (2, 3, 8)]
    total, tree = fn(4, edges)
    assert total == 8 and is_spanning_tree(4, tree)


@pytest.mark.parametrize("fn", [prim_heap, prim_dense])
def test_trivial_sizes(fn):
    assert fn(0, []) == (0.0, [])
    assert fn(1, []) == (0.0, [])
    assert fn(2, [(0, 1, 3)])[0] == 3


@pytest.mark.parametrize("fn", [prim_heap, prim_dense])
def test_disconnected_raises(fn):
    with pytest.raises(Disconnected):
        fn(4, [(0, 1, 1), (2, 3, 1)])


@pytest.mark.parametrize("fn", [prim_heap, prim_dense])
def test_self_loops_and_parallel_edges(fn):
    total, tree = fn(3, [(0, 0, 1), (0, 1, 9), (0, 1, 2), (1, 2, 3)])
    assert total == 5 and is_spanning_tree(3, tree)


def test_all_three_agree_on_random_graphs():
    rng = random.Random(5)
    for _ in range(300):
        n = rng.randint(2, 25)
        edges = rand_graph(rng, n, rng.randint(0, 60))
        h, ht = prim_heap(n, edges)
        d, dt = prim_dense(n, edges)
        k = kruskal(n, edges)
        assert h == d == k, (n, edges)
        assert is_spanning_tree(n, ht) and is_spanning_tree(n, dt)


def test_float_and_zero_and_negative_costs():
    edges = [(0, 1, 0.5), (1, 2, -2.0), (0, 2, 0)]
    assert prim_heap(3, edges)[0] == prim_dense(3, edges)[0] == kruskal(3, edges) == -2.0


def test_bad_input_rejected():
    for fn in (prim_heap, prim_dense, kruskal):
        with pytest.raises(ValueError):
            fn(2, [(0, 5, 1)])
        with pytest.raises(ValueError):
            fn(2, [(0, 1, float("nan"))])
