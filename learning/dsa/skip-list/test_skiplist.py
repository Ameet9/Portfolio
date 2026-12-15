import bisect
import random

import pytest

from skiplist import SkipList, ZSet


def sl(seed=0, **kw): return SkipList(rng=random.Random(seed), **kw)


# ---------- basics ----------
def test_empty():
    s = sl()
    assert len(s) == 0 and not s.search(1) and not s.delete(1) and list(s) == [] and s.rank(1) is None
    with pytest.raises(IndexError):
        s.kth(0)
    s.check_invariants()


def test_insert_search_delete_and_order():
    s = sl()
    for v in [5, 1, 9, 3, 7]:
        assert s.insert(v)
    assert list(s) == [1, 3, 5, 7, 9] and 7 in s and 4 not in s
    assert s.delete(5) and not s.delete(5)
    assert list(s) == [1, 3, 7, 9] and len(s) == 4
    s.check_invariants()


def test_duplicates_are_ignored():
    s = sl()
    assert s.insert(2) and not s.insert(2)
    assert len(s) == 1
    s.check_invariants()


def test_argument_validation():
    for kw in ({"max_level": 0}, {"max_level": 65}, {"p": 0}, {"p": 1}, {"p": 1.5}):
        with pytest.raises(ValueError):
            SkipList(**kw)


# ---------- randomized model check: behaves exactly like a sorted list ----------
def test_matches_sorted_list_model_with_invariants_after_every_operation():
    rng = random.Random(11)
    s, model = sl(5), []
    for step in range(4000):
        v = rng.randint(0, 150)
        if rng.random() < 0.55:
            added = s.insert(v)
            assert added == (v not in model)
            if added: bisect.insort(model, v)
        else:
            removed = s.delete(v)
            assert removed == (v in model)
            if removed: model.remove(v)
        if step % 7 == 0:
            s.check_invariants()
            assert list(s) == model and len(s) == len(model)
            probe = rng.randint(-5, 160)
            assert s.search(probe) == (probe in model)
            assert s.rank(probe) == (model.index(probe) if probe in model else None)
            if model:
                k = rng.randrange(len(model))
                assert s.kth(k) == model[k]
    s.check_invariants()


def test_rank_and_kth_are_inverses():
    s = sl(2)
    for v in random.Random(4).sample(range(10_000), 500): s.insert(v)
    for k in range(0, 500, 17):
        assert s.rank(s.kth(k)) == k


def test_iter_from_seeks_to_the_right_place():
    s = sl()
    for v in range(0, 100, 5): s.insert(v)
    assert list(s.iter_from(lambda k: k < 42))[:3] == [45, 50, 55]
    assert list(s.iter_from(lambda k: k < 45))[0] == 45          # lower bound is inclusive
    assert list(s.iter_from(lambda k: k < 1000)) == []


# ---------- the probabilistic part ----------
def test_level_distribution_matches_the_coin():
    s = sl(1)
    levels = [s.random_level() for _ in range(40_000)]
    for lvl in range(1, 6):
        frac = sum(l >= lvl for l in levels) / len(levels)
        assert abs(frac - 0.5 ** (lvl - 1)) < 0.015, (lvl, frac)
    assert max(levels) <= 16


def test_p_quarter_makes_sparser_lanes():
    half, quarter = sl(1, p=0.5), sl(1, p=0.25)
    for v in range(5000): half.insert(v); quarter.insert(v)
    assert sum(quarter.level_counts()[1:]) < sum(half.level_counts()[1:])


def test_each_level_holds_about_p_of_the_one_below():
    s = sl(3)
    for v in random.Random(1).sample(range(100_000), 20_000): s.insert(v)
    c = s.level_counts()
    assert c[0] == 20_000
    for a, b in zip(c[:4], c[1:5]):
        assert 0.44 < b / a < 0.56


def test_max_level_caps_height():
    s = sl(1, max_level=3)
    for v in range(2000): s.insert(v)
    assert s.level <= 3 and len(s.level_counts()) <= 3
    s.check_invariants()


def test_worst_case_all_level_one_is_still_correct_just_linear():
    """The O(n) worst case the interview asks about: every coin flip loses. Correct, but no express lanes."""
    s = SkipList(level_source=lambda: 1)
    for v in range(500): s.insert(v)
    s.check_invariants()
    assert s.level == 1 and list(s) == list(range(500))
    s.steps = 0; s.search(499)
    assert s.steps == 499                                         # walked the whole bottom lane


def test_search_cost_is_logarithmic_not_linear():
    rng = random.Random(8)
    for n in (1_000, 10_000, 100_000):
        s = sl(n)
        keys = rng.sample(range(10 * n), n)
        for k in keys: s.insert(k)
        s.steps = 0
        probes = rng.sample(keys, 300)
        for k in probes: s.search(k)
        avg = s.steps / 300
        assert avg < 3 * (n.bit_length()), (n, avg)               # ~ log2(n) * small constant, nowhere near n/2


# ---------- ZSet ----------
def test_zset_scores_ranks_and_ties():
    z = ZSet()
    assert z.add_score("alice", 50) and z.add_score("bob", 70) and z.add_score("carol", 50) and z.add_score("dave", 10)
    assert [z.get_rank(m) for m in ("dave", "alice", "carol", "bob")] == [0, 1, 2, 3]   # tie: alice < carol by member
    assert z.get_rank("nobody") is None and z.score("bob") == 70.0 and len(z) == 4


def test_zset_update_moves_member_and_does_not_duplicate():
    z = ZSet()
    z.add_score("a", 1); z.add_score("b", 2)
    assert z.add_score("a", 5) is False
    assert len(z) == 2 and z.get_rank("a") == 1 and z.score("a") == 5.0
    assert z.add_score("a", 5) is False                          # same score: no-op
    assert z.range_by_rank(0, -1) == [("b", 2.0), ("a", 5.0)]


def test_zset_remove():
    z = ZSet()
    z.add_score("a", 1)
    assert z.remove("a") and not z.remove("a") and "a" not in z and z.get_rank("a") is None
    assert z.range_by_score(-1e9, 1e9) == []


def test_range_by_score_inclusive_bounds_and_order():
    z = ZSet()
    for m, s in [("a", 10), ("b", 20), ("c", 20), ("d", 30), ("e", 40)]: z.add_score(m, s)
    assert z.range_by_score(20, 30) == [("b", 20.0), ("c", 20.0), ("d", 30.0)]
    assert z.range_by_score(21, 29) == []
    assert z.range_by_score(-float("inf"), float("inf")) == [("a", 10.0), ("b", 20.0), ("c", 20.0), ("d", 30.0), ("e", 40.0)]
    assert z.range_by_score(40, 10) == []


def test_range_by_rank_with_negative_and_out_of_range_indices():
    z = ZSet()
    for i in range(10): z.add_score(f"m{i}", i)
    assert [m for m, _ in z.range_by_rank(2, 4)] == ["m2", "m3", "m4"]
    assert [m for m, _ in z.range_by_rank(-3, -1)] == ["m7", "m8", "m9"]
    assert [m for m, _ in z.range_by_rank(8, 100)] == ["m8", "m9"]
    assert z.range_by_rank(5, 2) == [] and ZSet().range_by_rank(0, -1) == []


def test_zset_matches_a_dict_and_sort_oracle_on_random_workloads():
    rng = random.Random(21)
    z, truth = ZSet(rng=random.Random(2)), {}
    for step in range(3000):
        m = f"m{rng.randint(0, 80)}"
        if rng.random() < 0.7:
            sc = rng.randint(0, 25); z.add_score(m, sc); truth[m] = float(sc)
        else:
            assert z.remove(m) == (truth.pop(m, None) is not None)
        if step % 25 == 0:
            ordered = sorted(truth.items(), key=lambda kv: (kv[1], kv[0]))
            assert z.range_by_rank(0, -1) == ordered
            if ordered:
                pick = rng.choice(ordered)[0]
                assert z.get_rank(pick) == [k for k, _ in ordered].index(pick)
                lo, hi = sorted((rng.randint(0, 25), rng.randint(0, 25)))
                assert z.range_by_score(lo, hi) == [(k, v) for k, v in ordered if lo <= v <= hi]
    z._sl.check_invariants()


def test_zset_rejects_bad_input():
    z = ZSet()
    for member, score in [(1, 1.0), ("a", float("nan")), ("a", "5"), ("a", None), ("a", True)]:
        with pytest.raises((TypeError, ValueError)):
            z.add_score(member, score)
    with pytest.raises(ValueError):
        z.range_by_score(float("nan"), 1)
    assert len(z) == 0


def test_render_shows_sparser_upper_lanes():
    s = sl(3)
    for v in range(30): s.insert(v)
    lines = s.render().splitlines()
    dots = [l.count(".") for l in lines]
    assert dots == sorted(dots, reverse=True)                     # top lane has the most gaps
