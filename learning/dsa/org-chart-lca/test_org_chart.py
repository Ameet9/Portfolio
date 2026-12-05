import random
from types import SimpleNamespace

import pytest

from org_chart import (
    LcaIndex,
    Node,
    build_org_chart,
    find,
    lca_bst,
    lca_path_to_root,
    lca_recursive,
    path_to_root,
)

CASES = [
    ("Alice", "Bob", "Backend Mgr"),
    ("Alice", "Carol", "VP Eng"),
    ("Alice", "Erin", "CEO"),
    ("Erin", "Frank", "VP Sales"),
    ("Alice", "Backend Mgr", "Backend Mgr"),  # one is ancestor of the other
    ("Dan", "Dan", "Dan"),  # same node
    ("VP Eng", "VP Sales", "CEO"),
    ("CEO", "Frank", "CEO"),
]


@pytest.fixture(scope="module")
def chart():
    return build_org_chart()


@pytest.mark.parametrize("x,y,expected", CASES)
def test_all_three_approaches_match_hand_traced_answer(chart, x, y, expected):
    a, b = find(chart, x), find(chart, y)
    assert lca_path_to_root(a, b).name == expected
    assert lca_recursive(chart, a, b).name == expected
    assert LcaIndex(chart).lca(a, b).name == expected


def test_lca_is_symmetric(chart):
    a, b = find(chart, "Alice"), find(chart, "Erin")
    assert lca_path_to_root(a, b) is lca_path_to_root(b, a)
    assert lca_recursive(chart, a, b) is lca_recursive(chart, b, a)


def test_path_to_root_includes_both_ends(chart):
    assert [n.name for n in path_to_root(find(chart, "Alice"))] == ["Alice", "Backend Mgr", "VP Eng", "CEO"]


def test_different_trees_have_no_lca():
    t1, t2 = Node("X"), Node("Y")
    assert lca_path_to_root(t1, t2) is None


def test_find_missing_returns_none(chart):
    assert find(chart, "Nobody") is None


def test_single_node_tree():
    solo = Node("Solo")
    assert lca_recursive(solo, solo, solo) is solo
    assert LcaIndex(solo).lca(solo, solo) is solo


def random_tree(n, seed):
    rng = random.Random(seed)
    nodes = [Node("n0")]
    for i in range(1, n):
        nodes.append(rng.choice(nodes).add_report(f"n{i}"))
    return nodes


@pytest.mark.parametrize("seed", range(5))
def test_randomized_cross_validation(seed):
    nodes = random_tree(200, seed)
    root, rng = nodes[0], random.Random(seed + 100)
    index = LcaIndex(root)
    for _ in range(100):
        a, b = rng.choice(nodes), rng.choice(nodes)
        expected = lca_path_to_root(a, b)
        assert lca_recursive(root, a, b) is expected
        assert index.lca(a, b) is expected


def test_deep_chain_does_not_blow_up_index():
    root = Node("n0")
    cur = root
    for i in range(1, 2000):
        cur = cur.add_report(f"n{i}")
    assert LcaIndex(root).lca(cur, root) is root


def bst(vals):
    def insert(node, v):
        if node is None:
            return SimpleNamespace(val=v, left=None, right=None)
        side = "left" if v < node.val else "right"
        setattr(node, side, insert(getattr(node, side), v))
        return node

    root = None
    for v in vals:
        root = insert(root, v)
    return root


def test_bst_lca():
    root = bst([6, 2, 8, 0, 4, 7, 9, 3, 5])
    assert lca_bst(root, 2, 8).val == 6
    assert lca_bst(root, 2, 4).val == 2
    assert lca_bst(root, 3, 5).val == 4
