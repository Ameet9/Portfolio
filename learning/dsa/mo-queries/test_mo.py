import random

import pytest

from mo import _Window, block_size, brute_force, mo_answer


def test_small_example():
    a = [1, 2, 2, 3, 3, 3, 2]
    assert mo_answer(a, [(0, 6), (0, 0), (1, 2), (3, 5), (2, 3)])[0] == [(3, 2), (1, 1), (2, 2), (3, 3), (1, 2)]


def test_ties_pick_the_smallest_value():
    assert mo_answer([5, 5, 2, 2, 9], [(0, 4)])[0] == [(2, 2)]


def test_answers_come_back_in_original_query_order():
    a = list(range(20))
    qs = [(19, 19), (0, 0), (10, 10), (5, 5)]
    assert [v for _, v in mo_answer(a, qs)[0]] == [19, 0, 10, 5]


def test_empty_queries_and_single_element():
    assert mo_answer([1, 2, 3], []) == ([], 0)
    assert mo_answer([7], [(0, 0)])[0] == [(1, 7)]


def test_duplicate_queries():
    assert mo_answer([1, 1, 2], [(0, 2), (0, 2), (0, 2)])[0] == [(2, 1)] * 3


@pytest.mark.parametrize("q", [(-1, 0), (0, 3), (2, 1), (3, 3)])
def test_invalid_queries_rejected_for_a_length_3_array(q):
    with pytest.raises(IndexError):
        mo_answer([1, 2, 3], [q])
    with pytest.raises(IndexError):
        brute_force([1, 2, 3], [q])


def test_invalid_block_size():
    with pytest.raises(ValueError):
        mo_answer([1, 2], [(0, 1)], block=0)


def test_window_max_frequency_can_drop_when_removing():
    w = _Window([1, 1, 1, 2, 2])
    for i in range(5):
        w.add(i)
    assert w.max_freq == 3
    w.remove(0)
    w.remove(1)
    assert w.max_freq == 2 and w.mode_value() in (1, 2)
    w.remove(2)
    assert w.max_freq == 2 and w.mode_value() == 2


def test_window_max_freq_stays_when_another_value_shares_the_top():
    w = _Window([1, 1, 2, 2])
    for i in range(4):
        w.add(i)
    w.remove(0)
    assert w.max_freq == 2 and w.mode_value() == 2


def test_block_size_scales_like_n_over_sqrt_q():
    assert block_size(10_000, 100) == 1000 and block_size(10, 0) >= 1 and block_size(1, 1) == 1


@pytest.mark.parametrize("seed", range(120))
def test_matches_brute_force_random(seed):
    rng = random.Random(seed)
    n = rng.randint(1, 60)
    a = [rng.randint(0, rng.choice([2, 5, 30])) for _ in range(n)]
    qs = []
    for _ in range(rng.randint(1, 50)):
        l = rng.randrange(n)
        qs.append((l, rng.randrange(l, n)))
    expected = brute_force(a, qs)
    assert mo_answer(a, qs)[0] == expected
    assert mo_answer(a, qs, odd_even=False)[0] == expected
    assert mo_answer(a, qs, block=rng.randint(1, n))[0] == expected


def test_negative_and_large_values():
    a = [-5, 10**12, -5, 10**12, -5]
    assert mo_answer(a, [(0, 4), (1, 3)])[0] == [(3, -5), (2, 10**12)]


def test_pointer_moves_scale_far_below_naive_and_odd_even_helps():
    rng = random.Random(1)
    n, q = 20_000, 5_000
    a = [rng.randint(0, 50) for _ in range(n)]
    qs = []
    for _ in range(q):
        l = rng.randrange(n)
        qs.append((l, rng.randrange(l, n)))
    ans, moves = mo_answer(a, qs)
    naive_steps = sum(r - l + 1 for l, r in qs)
    assert moves < naive_steps / 10  # ~ (n+q)*sqrt(n) vs n*q/3
    _, plain = mo_answer(a, qs, odd_even=False)
    assert moves < plain
    assert ans[:20] == brute_force(a, qs[:20])


def test_move_count_is_exact_on_a_hand_traced_example():
    # one query (2, 4) from the empty window (0, -1): add 2,3,4 -> but L is already <= 2, so R grows 5 times then L shrinks twice
    assert mo_answer([1, 2, 3, 4, 5], [(2, 4)], block=10)[1] == 5 + 2
    # moving left uses the grow-left loop: second query (0, 4) after (2, 4) adds indices 1 and 0
    assert mo_answer([1, 2, 3, 4, 5], [(2, 4), (0, 4)], block=10)[1] == 5 + 2 + 2
