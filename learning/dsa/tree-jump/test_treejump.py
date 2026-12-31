import random
import time

import pytest

from treejump import BinaryLifting, naive_kth, naive_lca

#        0
#      /   \
#     1     2
#    / \     \
#   3   4     5
#  /
# 6
SMALL = [-1, 0, 0, 1, 1, 2, 3]


def random_tree(n, rng, chain=0.0):
    return [-1] + [i - 1 if rng.random() < chain else rng.randrange(i) for i in range(1, n)]


def test_small_tree_hand_checked():
    t = BinaryLifting(SMALL)
    assert t.lca(6, 4) == 1 and t.lca(6, 5) == 0 and t.lca(3, 6) == 3 and t.lca(5, 5) == 5
    assert t.kth_ancestor(6, 1) == 3 and t.kth_ancestor(6, 3) == 0 and t.kth_ancestor(6, 4) == -1
    assert t.kth_ancestor(6, 0) == 6
    assert t.depth == [0, 1, 1, 2, 2, 2, 3]


def test_distance_and_ancestor_checks():
    t = BinaryLifting(SMALL)
    assert t.distance(6, 5) == 5 and t.distance(3, 4) == 2 and t.distance(2, 2) == 0
    assert t.is_ancestor(1, 6) and t.is_ancestor(6, 6) and not t.is_ancestor(2, 6) and not t.is_ancestor(6, 1)


def test_single_node_and_empty_tree():
    t = BinaryLifting([-1])
    assert t.lca(0, 0) == 0 and t.kth_ancestor(0, 0) == 0 and t.kth_ancestor(0, 1) == -1
    assert BinaryLifting([]).n == 0


def test_table_size_is_log_of_depth():
    chain = BinaryLifting([-1] + list(range(1000)))
    assert chain.levels == 1000 .bit_length() and len(chain.up) == chain.levels


@pytest.mark.parametrize("bad", [[0, 0], [-1, -1], [-1, 5], [1, 0, -1][:2], [-1, 2, 1]])
def test_invalid_trees_rejected(bad):
    with pytest.raises(ValueError):
        BinaryLifting(bad)


def test_cycle_unreachable_from_root_rejected():
    with pytest.raises(ValueError, match="cycle"):
        BinaryLifting([-1, 2, 1])


def test_query_validation():
    t = BinaryLifting(SMALL)
    for bad in (-1, 7):
        with pytest.raises(IndexError):
            t.lca(bad, 0)
        with pytest.raises(IndexError):
            t.kth_ancestor(bad, 1)
        with pytest.raises(IndexError):
            t.is_ancestor(0, bad)
    with pytest.raises(ValueError):
        t.kth_ancestor(1, -1)


@pytest.mark.parametrize("seed", range(60))
def test_matches_naive_on_random_trees(seed):
    rng = random.Random(seed)
    n = rng.randint(1, 60)
    parent = random_tree(n, rng, chain=rng.choice([0.0, 0.5, 0.95]))
    t = BinaryLifting(parent)
    for _ in range(80):
        u, v = rng.randrange(n), rng.randrange(n)
        k = rng.randint(0, n + 2)
        assert t.lca(u, v) == naive_lca(parent, u, v)
        assert t.kth_ancestor(u, k) == naive_kth(parent, u, k)
        l = t.lca(u, v)
        assert t.is_ancestor(l, u) and t.is_ancestor(l, v)
        assert t.is_ancestor(u, v) == (naive_lca(parent, u, v) == u)


def test_every_pair_exhaustive_on_small_tree():
    t = BinaryLifting(SMALL)
    for u in range(7):
        for v in range(7):
            assert t.lca(u, v) == naive_lca(SMALL, u, v) == t.lca(v, u)


def test_deep_chain_is_fast_where_naive_is_slow():
    n = 100_000
    parent = [-1] + list(range(n - 1))
    t = BinaryLifting(parent)
    assert t.depth[-1] == n - 1
    rng = random.Random(0)
    qs = [(rng.randrange(n), rng.randrange(n)) for _ in range(2000)]
    start = time.perf_counter()
    got = [t.lca(u, v) for u, v in qs]
    fast = time.perf_counter() - start
    assert got == [min(u, v) for u, v in qs]  # on a chain the LCA is the shallower node
    start = time.perf_counter()
    [naive_lca(parent, u, v) for u, v in qs[:50]]
    slow_per_query = (time.perf_counter() - start) / 50
    assert fast / 2000 < slow_per_query
