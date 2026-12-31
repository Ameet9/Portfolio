import random

import pytest

from orgdepth import Node, brute_force_diameter, brute_force_max_path_sum, diameter, max_path_sum, render


def tree(spec):
    """spec: (name, score, [children...])"""
    name, score, kids = spec
    return Node(name, score, [tree(k) for k in kids])


def chain(n, score=1):
    root = cur = Node("n0", score)
    for i in range(1, n):
        nxt = Node(f"n{i}", score)
        cur.children.append(nxt)
        cur = nxt
    return root


ORG = ("ceo", 5, [("cto", 3, [("dev1", 8, []), ("dev2", -2, [("intern", 20, [])])]), ("cfo", 4, [("acct", 1, [])])])


def test_single_node():
    n = Node("solo", -7)
    assert diameter(n) == (0, ["solo"])
    assert max_path_sum(n) == (-7, ["solo"])


def test_diameter_through_root():
    d, path = diameter(tree(ORG))
    assert d == 5 and path[0] in {"intern", "acct"} and path[-1] in {"intern", "acct"}
    assert path in (["intern", "dev2", "cto", "ceo", "cfo", "acct"], ["acct", "cfo", "ceo", "cto", "dev2", "intern"])


def test_diameter_not_through_root():
    t = tree(("r", 0, [("a", 0, [("b", 0, [("c", 0, []), ("d", 0, [])]), ("e", 0, [("f", 0, []), ("g", 0, [])])])]))
    d, path = diameter(t)
    assert d == 4 and "r" not in path  # c-b-a-e-f beats anything through the root (r-a-b-c is only 3)
    assert d == brute_force_diameter(t)


def test_max_path_sum_hand_checked():
    t = tree(ORG)
    s, path = max_path_sum(t)
    assert s == 31  # intern 20 + dev2 -2 + cto 3 + ceo 5 + cfo 4 + acct 1
    assert path in (["intern", "dev2", "cto", "ceo", "cfo", "acct"], ["acct", "cfo", "ceo", "cto", "dev2", "intern"])
    assert s == brute_force_max_path_sum(t)


def _score(root, name):
    stack = [root]
    while stack:
        n = stack.pop()
        if n.name == name:
            return n.score
        stack.extend(n.children)
    raise KeyError(name)


def test_negative_branch_is_dropped_but_negative_root_still_bridges():
    t = tree(("r", -10, [("a", 5, []), ("b", 7, [])]))
    assert max_path_sum(t)[0] == 7  # bridging through r costs more than it gains
    t2 = tree(("r", -1, [("a", 5, []), ("b", 7, [])]))
    assert max_path_sum(t2)[0] == 11


def test_all_negative_picks_the_single_best_node():
    t = tree(("r", -5, [("a", -3, []), ("b", -9, [("c", -1, [])])]))
    assert max_path_sum(t) == (-1, ["c"])


def test_path_may_skip_the_root_entirely():
    t = tree(("r", 1, [("a", 100, [("x", 50, []), ("y", 60, [])]), ("b", -50, [])]))
    s, path = max_path_sum(t)
    assert s == 210 and set(path) == {"x", "a", "y"}


def test_wide_star_uses_only_two_best_children():
    t = tree(("hub", 1, [(f"l{i}", i, []) for i in range(1, 8)]))
    assert max_path_sum(t)[0] == 1 + 7 + 6
    assert diameter(t)[0] == 2


def test_deep_chain_no_recursion_limit():
    n = 50_000
    c = chain(n)
    assert diameter(c)[0] == n - 1
    assert max_path_sum(c)[0] == n


def test_render():
    assert render(tree(("a", 1, [("b", 2, []), ("c", 3, [("d", 4, [])])]))) == "a (1)\n  b (2)\n  c (3)\n    d (4)"


def random_tree(rng, n):
    nodes = [Node("n0", rng.randint(-9, 9))]
    for i in range(1, n):
        child = Node(f"n{i}", rng.randint(-9, 9))
        rng.choice(nodes).children.append(child)
        nodes.append(child)
    return nodes[0]


@pytest.mark.parametrize("seed", range(150))
def test_matches_brute_force_on_random_trees(seed):
    rng = random.Random(seed)
    t = random_tree(rng, rng.randint(1, 14))
    d, dpath = diameter(t)
    s, spath = max_path_sum(t)
    assert d == brute_force_diameter(t) and len(dpath) == d + 1
    assert s == brute_force_max_path_sum(t)
    assert sum(_score(t, name) for name in spath) == s
    assert len(set(spath)) == len(spath) and len(set(dpath)) == len(dpath)


def test_zero_gain_branches_are_not_dragged_into_the_path():
    t = tree(("r", 1, [("a", 0, []), ("b", 5, [])]))
    s, path = max_path_sum(t)
    assert s == 6 and set(path) == {"r", "b"}
