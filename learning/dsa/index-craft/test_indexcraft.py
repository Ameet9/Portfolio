import math
import random

import pytest

from indexcraft import BTree


def test_rejects_degree_below_two():
    with pytest.raises(ValueError):
        BTree(1)


def test_empty_tree():
    t = BTree()
    assert len(t) == 0 and list(t) == [] and t.height() == 1
    assert 5 not in t and t.get(5) is None and t.get(5, "d") == "d"
    assert t.range(0, 100) == []
    t.validate()


def test_insert_get_contains_and_sorted_iteration():
    t = BTree(2)
    for k in [10, 20, 5, 6, 12, 30, 7, 17]:
        t.insert(k, str(k))
        t.validate()
    assert list(t) == [5, 6, 7, 10, 12, 17, 20, 30]
    assert t.get(12) == "12" and 12 in t and 13 not in t
    assert len(t) == 8


def test_duplicate_key_replaces_value_without_growth():
    t = BTree(2)
    for k in range(20):
        t.insert(k, "a")
    nodes, h, splits = t.node_count(), t.height(), t.splits
    t.insert(7, "b")
    assert t.get(7) == "b" and len(t) == 20
    assert (t.node_count(), t.height(), t.splits) == (nodes, h, splits)
    t.validate()


def test_root_split_grows_height_by_one_at_exactly_2t_keys():
    t = BTree(3)                                          # max 5 keys per node
    for k in range(5):
        t.insert(k)
    assert t.height() == 1 and t.splits == 0
    t.insert(5)                                           # 6th key forces the root to split
    assert t.height() == 2 and t.splits == 1
    t.validate()


@pytest.mark.parametrize("deg", [2, 3, 4, 8])
@pytest.mark.parametrize("order", ["asc", "desc", "random"])
def test_invariants_hold_after_every_insert(deg, order):
    keys = list(range(300))
    if order == "desc":
        keys.reverse()
    elif order == "random":
        random.Random(deg).shuffle(keys)
    t = BTree(deg)
    for k in keys:
        t.insert(k, -k)
        t.validate()
    assert list(t) == sorted(keys)
    assert all(t.get(k) == -k for k in keys)


@pytest.mark.parametrize("seed", range(25))
def test_random_ops_against_dict_oracle(seed):
    rng = random.Random(seed)
    t, d = BTree(rng.choice([2, 3, 5])), {}
    for _ in range(500):
        k = rng.randint(0, 150)
        v = rng.random()
        t.insert(k, v)
        d[k] = v
    t.validate()
    assert dict(t.items()) == d and list(t) == sorted(d)
    for _ in range(100):
        lo = rng.randint(-10, 160)
        hi = lo + rng.randint(0, 60)
        assert t.range(lo, hi) == sorted((k, v) for k, v in d.items() if lo <= k <= hi)


def test_range_edges():
    t = BTree(2)
    for k in range(0, 100, 2):
        t.insert(k)
    assert [k for k, _ in t.range(10, 20)] == [10, 12, 14, 16, 18, 20]      # inclusive both ends
    assert [k for k, _ in t.range(11, 11)] == []
    assert [k for k, _ in t.range(-5, 1)] == [0]
    assert [k for k, _ in t.range(98, 500)] == [98]
    assert t.range(20, 10) == []


def test_string_keys():
    t = BTree(2)
    for w in "the quick brown fox jumps over the lazy dog".split():
        t.insert(w, len(w))
    assert list(t) == sorted(set("the quick brown fox jumps over the lazy dog".split()))
    t.validate()


def test_height_stays_logarithmic_and_much_lower_than_a_binary_tree():
    n = 100_000
    t = BTree(50)                                         # fan-out up to 100, like a disk page
    for k in range(n):                                    # sorted input: worst case for a naive BST
        t.insert(k)
    t.validate()
    # all nodes have >= t children (except root) => height <= 1 + log_t((n+1)/2)
    assert t.height() <= 1 + math.log((n + 1) / 2, 50) + 1e-9
    assert t.height() <= 4
    assert t.height() < math.log2(n) / 3                  # log2(100k) ~ 16.6 levels for a balanced binary tree


def test_ascending_inserts_leave_nodes_at_least_half_full():
    t = BTree(10)
    for k in range(5000):
        t.insert(k)
    t.validate()                                          # min-occupancy is part of validate()
    assert t.node_count() <= 5000 / 9 + t.height() + 5     # >= t-1 = 9 keys per non-root node


def test_validate_detects_corruption():
    t = BTree(2)
    for k in range(30):
        t.insert(k)
    t.root.keys[0], t.root.keys[-1] = t.root.keys[-1], t.root.keys[0]
    with pytest.raises(AssertionError):
        t.validate()
    t2 = BTree(2)
    for k in range(30):
        t2.insert(k)
    t2._size += 1
    with pytest.raises(AssertionError):
        t2.validate()
