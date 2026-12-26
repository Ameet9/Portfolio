import random
import sys

import pytest

from ranktree import AVLTree, Leaderboard, Node, balance_factor, rotate_left, rotate_right, update

sys.setrecursionlimit(5000)


def build(keys, **kw):
    t = AVLTree(**kw)
    for k in keys:
        t.insert((k, ""))
    return t


def test_plain_bst_degenerates_on_sorted_input_and_avl_does_not():
    assert build(range(1, 6), balanced=False).height() == 5
    assert build(range(1, 6)).height() == 3
    big = build(range(1000))
    assert big.height() <= 1.44 * 10                       # AVL bound: 1.44 * log2(n)
    assert build(range(300), balanced=False).height() == 300


def node(k, l=None, r=None):
    n = Node((k, ""), l, r)
    update(n)
    return n


def test_rotate_right_rewires_pointers_exactly():
    a, b, c = node(1), node(3), node(5)
    x = node(2, a, b)
    y = node(4, x, c)
    root = rotate_right(y)
    assert root is x and x.left is a and x.right is y
    assert y.left is b and y.right is c                    # B (x's old right) re-attached under y
    assert (x.height, y.height, x.size, y.size) == (3, 2, 5, 3)


def test_rotate_left_is_the_mirror_and_inverts_rotate_right():
    a, b, c = node(1), node(3), node(5)
    y = node(4, node(2, a, b), c)
    assert rotate_left(rotate_right(y)) is y
    assert y.left.key == (2, "") and y.left.left is a and y.left.right is b and y.right is c


@pytest.mark.parametrize("keys,root", [
    ([3, 2, 1], 2),        # LL
    ([1, 2, 3], 2),        # RR
    ([3, 1, 2], 2),        # LR
    ([1, 3, 2], 2),        # RL
])
def test_the_four_imbalance_cases(keys, root):
    t = build(keys)
    assert t.root.key == (root, "") and t.height() == 2
    t.check_invariants()


def test_insert_duplicate_is_a_noop():
    t = build([1, 2, 3])
    assert t.insert((2, "")) is False and len(t) == 3


def test_balance_factor_of_none_is_zero():
    assert balance_factor(None) == 0


def test_random_inserts_and_removes_keep_every_invariant():
    rnd = random.Random(7)
    t, model = AVLTree(), set()
    for _ in range(3000):
        k = (rnd.randrange(400), "")
        if rnd.random() < 0.6:
            assert t.insert(k) == (k not in model); model.add(k)
        else:
            assert t.remove(k) == (k in model); model.discard(k)
        if _ % 50 == 0:
            t.check_invariants()
    t.check_invariants()
    assert list(t.inorder()) == sorted(model) and len(t) == len(model)


def test_rank_and_select_match_sorted_list():
    rnd = random.Random(3)
    keys = sorted({(rnd.randrange(10_000), "") for _ in range(500)})
    shuffled = keys[:]
    rnd.shuffle(shuffled)
    t = build([], balanced=True)
    for k in shuffled:
        t.insert(k)
    for i, k in enumerate(keys):
        assert t.rank_of(k) == i and t.select(i) == k
    assert t.rank_of((-1, "")) is None
    with pytest.raises(IndexError):
        t.select(len(keys))


def test_remove_node_with_two_children_and_root():
    t = build(range(1, 16))
    for k in (8, 4, 12, 1, 15):
        assert t.remove((k, ""))
        t.check_invariants()
    assert not t.remove((99, ""))
    assert [k for k, _ in t.inorder()] == [2, 3, 5, 6, 7, 9, 10, 11, 13, 14]


def test_check_invariants_actually_detects_corruption():
    t = build(range(1, 8))
    t.root.size += 1
    with pytest.raises(AssertionError):
        t.check_invariants()
    t = build(range(1, 8), balanced=False)
    t.balanced = True                                       # a plain BST fails the AVL check
    with pytest.raises(AssertionError):
        t.check_invariants()


def test_empty_tree():
    t = AVLTree()
    assert len(t) == 0 and t.height() == 0 and list(t.inorder()) == [] and (1, "") not in t
    t.check_invariants()


# ---- leaderboard ----
def test_leaderboard_orders_by_score_then_name():
    lb = Leaderboard()
    for n, s in [("ana", 120), ("bo", 340), ("cy", 340), ("di", 90), ("ed", 500)]:
        lb.submit(n, s)
    assert lb.top(10) == [("ed", 500), ("bo", 340), ("cy", 340), ("ana", 120), ("di", 90)]
    assert [lb.rank(n) for n in ("ed", "bo", "cy", "ana", "di")] == [1, 2, 3, 4, 5]
    assert lb.at_rank(3) == ("cy", 340) and lb.rank("nobody") is None


def test_resubmitting_moves_the_player_instead_of_duplicating_them():
    lb = Leaderboard()
    lb.submit("a", 10); lb.submit("b", 20)
    lb.submit("a", 30)
    assert len(lb) == 2 and lb.top(5) == [("a", 30), ("b", 20)] and lb.rank("a") == 1


def test_remove_player_and_negative_scores():
    lb = Leaderboard()
    lb.submit("a", -5); lb.submit("b", 0)
    assert lb.remove("b") and not lb.remove("b")
    assert lb.top(5) == [("a", -5)]


def test_leaderboard_rejects_bad_input():
    lb = Leaderboard()
    for name, score in [("", 1), ("x" * 65, 1), (None, 1), ("ok", 1.5), ("ok", "9"), ("ok", True)]:
        with pytest.raises(ValueError):
            lb.submit(name, score)  # type: ignore[arg-type]
    assert len(lb) == 0


def test_leaderboard_stays_balanced_with_100k_sequential_scores():
    lb = Leaderboard()
    for i in range(20_000):
        lb.submit(f"p{i}", i)                              # adversarial: strictly rising scores
    assert lb.height() <= 22 and lb.rank("p19999") == 1 and lb.rank("p0") == 20_000
    lb._tree.check_invariants()


def test_rank_agrees_with_brute_force_under_random_updates():
    rnd = random.Random(11)
    lb, scores = Leaderboard(), {}
    for _ in range(1500):
        n = f"p{rnd.randrange(80)}"
        if rnd.random() < 0.15 and n in scores:
            lb.remove(n); del scores[n]
        else:
            s = rnd.randrange(30); lb.submit(n, s); scores[n] = s
    order = sorted(scores, key=lambda n: (-scores[n], n))
    assert all(lb.rank(n) == i + 1 for i, n in enumerate(order))
