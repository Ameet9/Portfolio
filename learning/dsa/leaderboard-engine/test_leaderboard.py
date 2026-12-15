import random

import pytest

from leaderboard import BruteLeaderboard, Fenwick, Leaderboard


def test_fenwick_matches_brute_prefix_sums_under_random_updates():
    rng = random.Random(1)
    n = 200
    arr = [0] * (n + 1)
    f = Fenwick(n)
    for _ in range(1000):
        i = rng.randint(1, n)
        d = rng.randint(-50, 50)
        arr[i] += d
        f.update(i, d)
        q = rng.randint(0, n)
        assert f.prefix(q) == sum(arr[1:q + 1])


def test_fenwick_linear_build_equals_repeated_updates():
    vals = [random.Random(2).randint(0, 9) for _ in range(77)]
    a = Fenwick.from_values(vals)
    b = Fenwick(77)
    for i, v in enumerate(vals, 1):
        b.update(i, v)
    assert a.tree == b.tree


def test_fenwick_bounds_and_lowbit_zero_guard():
    f = Fenwick(8)
    for bad in (0, 9, -1):
        with pytest.raises(IndexError):
            f.update(bad, 1)
    with pytest.raises(IndexError):
        f.prefix(9)
    assert f.prefix(0) == 0
    with pytest.raises(ValueError):
        Fenwick(0)


def test_find_by_count():
    f = Fenwick.from_values([0, 2, 0, 1, 3])
    assert [f.find_by_count(k) for k in range(1, 7)] == [2, 2, 4, 5, 5, 5]


def test_small_leaderboard_by_hand():
    lb = Leaderboard(1000)
    for p, s in [("a", 50), ("b", 80), ("c", 80), ("d", 10)]:
        lb.set_score(p, s)
    assert [lb.rank(p) for p in "abcd"] == [3, 1, 1, 4]           # ties share rank 1
    assert lb.total_below_rank(1) == 50 + 80 + 10                 # everyone after the first place
    assert lb.total_below_rank(2) == 60
    assert lb.total_below_rank(4) == 0 and lb.total_below_rank(0) == 220
    assert lb.top_k_sum(2) == 160 and lb.kth_best_score(3) == 50 and lb.kth_best_score(5) is None


def test_update_moves_player_and_remove_works():
    lb = Leaderboard(100)
    lb.set_score("a", 10); lb.set_score("b", 20)
    lb.set_score("a", 30)
    assert lb.rank("a") == 1 and len(lb) == 2 and lb.top_k_sum(1) == 30
    lb.remove("a")
    assert len(lb) == 1 and lb.rank("b") == 1
    with pytest.raises(KeyError):
        lb.remove("a")


def test_empty_leaderboard():
    lb = Leaderboard(10)
    assert lb.total_below_rank(0) == 0 and lb.top_k_sum(0) == 0 and lb.kth_best_score(1) is None


@pytest.mark.parametrize("bad", [-1, 101, 1.5, "7", None, True])
def test_rejects_invalid_scores(bad):
    with pytest.raises(ValueError):
        Leaderboard(100).set_score("a", bad)


def test_query_arguments_validated():
    lb = Leaderboard(10)
    lb.set_score("a", 1)
    for call in (lambda: lb.total_below_rank(2), lambda: lb.top_k_sum(-1), lambda: lb.sum_of_bottom(5)):
        with pytest.raises(ValueError):
            call()


def test_matches_brute_force_on_random_workload():
    rng = random.Random(9)
    for max_score in (5, 60, 1000):                  # small max_score forces many ties
        lb, br = Leaderboard(max_score), BruteLeaderboard()
        players = [f"p{i}" for i in range(40)]
        for step in range(1500):
            p = rng.choice(players)
            if p in br._scores and rng.random() < 0.15:
                lb.remove(p); br.remove(p)
            else:
                s = rng.randint(0, max_score)
                lb.set_score(p, s); br.set_score(p, s)
            n = len(br)
            if n:
                q = rng.choice(list(br._scores))
                assert lb.rank(q) == br.rank(q)
                r = rng.randint(0, n)
                assert lb.total_below_rank(r) == br.total_below_rank(r)
                assert lb.top_k_sum(r) == br.top_k_sum(r)
                k = rng.randint(1, n)
                assert lb.kth_best_score(k) == br.kth_best_score(k)
