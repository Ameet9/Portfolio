import itertools
import random

import pytest

from changemaker import (Counter, count_combinations, count_permutations, main, min_coins_brute, min_coins_memo, min_coins_table)


def oracle_min(coins, amount):
    """Independent exhaustive: BFS over reachable sums level by level."""
    seen, frontier, n = {0}, {0}, 0
    while frontier:
        if amount in frontier:
            return n
        n += 1
        frontier = {s + c for s in frontier for c in coins if s + c <= amount} - seen
        seen |= frontier
    return None


def oracle_combos(coins, amount):
    cs = sorted(set(coins))
    def go(i, left):
        if left == 0: return 1
        if i == len(cs): return 0
        return sum(go(i + 1, left - k * cs[i]) for k in range(left // cs[i] + 1))
    return go(0, amount)


def oracle_perms(coins, amount):
    cs = set(coins)
    def go(left):
        if left == 0: return 1
        return sum(go(left - c) for c in cs if c <= left)
    return go(amount)


def all_min(coins, amount):
    return (min_coins_brute(coins, amount), min_coins_memo(coins, amount), min_coins_table(coins, amount)[0])


def test_plans_style_examples():
    assert all_min([1, 2, 5], 11) == (3, 3, 3)
    assert min_coins_table([1, 2, 5], 11) == (3, [5, 5, 1])
    assert all_min([2], 3) == (None, None, None) and min_coins_table([2], 3) == (None, None)
    assert all_min([1], 0) == (0, 0, 0) and min_coins_table([1], 0) == (0, [])


def test_greedy_fails_so_dp_is_needed():
    assert all_min([1, 3, 4], 6) == (2, 2, 2) and min_coins_table([1, 3, 4], 6)[1] == [3, 3]      # greedy 4+1+1 = 3 coins


def test_unreachable_amounts_and_empty_coin_set():
    assert all_min([5, 10], 7) == (None, None, None)
    assert all_min([], 5) == (None, None, None) and all_min([], 0) == (0, 0, 0)
    assert count_combinations([], 0) == 1 and count_combinations([], 3) == 0


def test_duplicates_in_coin_list_do_not_change_anything():
    assert count_combinations([1, 2, 2, 1], 4) == count_combinations([1, 2], 4) == 3
    assert min_coins_table([5, 5, 1, 1], 6) == (2, [5, 1])


def test_unsorted_coin_input():
    assert min_coins_table([5, 1, 2], 11) == (3, [5, 5, 1])


def test_reconstruction_sums_to_amount_uses_only_given_coins_and_has_min_length():
    rng = random.Random(5)
    for _ in range(200):
        coins = rng.sample(range(1, 30), rng.randint(1, 5)); amt = rng.randint(0, 120)
        n, used = min_coins_table(coins, amt)
        if n is None:
            assert used is None and oracle_min(coins, amt) is None
        else:
            assert sum(used) == amt and len(used) == n and set(used) <= set(coins) and n == oracle_min(coins, amt)


@pytest.mark.parametrize("seed", range(40))
def test_all_three_min_variants_match_the_bfs_oracle(seed):
    r = random.Random(seed)
    coins = [r.randint(1, 12) for _ in range(r.randint(1, 4))]; amt = r.randint(0, 22)
    assert all_min(coins, amt) == (oracle_min(coins, amt),) * 3


@pytest.mark.parametrize("seed", range(40))
def test_counting_matches_exhaustive_oracles(seed):
    r = random.Random(100 + seed)
    coins = [r.randint(1, 9) for _ in range(r.randint(1, 4))]; amt = r.randint(0, 18)
    assert count_combinations(coins, amt) == oracle_combos(coins, amt)
    assert count_permutations(coins, amt) == oracle_perms(coins, amt)


def test_the_loop_order_trap():
    # amount 4, coins {1,2,3}: combinations {1111,112,22,13} = 4; ordered sequences: 1111, 112 x3, 22, 13 x2 = 7
    assert count_combinations([1, 2, 3], 4) == 4 and count_permutations([1, 2, 3], 4) == 7
    assert count_combinations([1, 2, 5], 5) == 4                      # LeetCode 518 example
    assert count_combinations([2], 3) == 0 and count_combinations([10], 10) == 1
    assert count_combinations([1, 2, 5], 0) == 1 and count_permutations([1, 2, 5], 0) == 1


def test_known_big_counts():
    assert count_combinations([1, 5, 10, 25, 50, 100], 100) == 293          # classic "ways to make a dollar" with half-dollar and dollar coins
    assert count_combinations([1, 5, 10, 25], 100) == 242
    assert count_permutations([1, 2], 10) == 89                             # Fibonacci


def test_brute_force_recomputes_subproblems_massively():
    c = Counter(); min_coins_brute([1, 2, 5], 12, c)
    assert c.per_amount[5] > 20 and c.calls > 500                           # overlapping subproblems made visible
    c2 = Counter(); min_coins_brute([1, 2, 5], 8, c2)
    assert c2.calls < c.calls


def test_memo_survives_amounts_beyond_default_recursion_limit():
    assert min_coins_memo([1, 7], 5000) == 5000 // 7 + 5000 % 7              # 714 sevens + 2 ones
    assert min_coins_memo([1, 7], 5000) == min_coins_table([1, 7], 5000)[0]


def test_large_amount_table_is_fast_and_correct():
    n, used = min_coins_table([1, 5, 10, 25, 50, 100], 99_999)
    assert sum(used) == 99_999 and n == len(used) == 999 + 8                  # 999 hundreds + (50+25+10+10+1+1+1+1)


@pytest.mark.parametrize("bad_amount", [-1, 2.5, "3", None, True])
def test_bad_amount(bad_amount):
    for f in (min_coins_brute, min_coins_memo, min_coins_table, count_combinations, count_permutations):
        with pytest.raises(ValueError):
            f([1, 2], bad_amount)


@pytest.mark.parametrize("bad_coins", [[0], [-1, 2], [1.5], ["2"], [True], [None]])
def test_bad_coins(bad_coins):
    for f in (min_coins_brute, min_coins_memo, min_coins_table, count_combinations, count_permutations):
        with pytest.raises(ValueError):
            f(bad_coins, 5)


def test_cli(capsys):
    assert main(["11", "1", "2", "5"]) == 0
    out = capsys.readouterr().out
    assert "fewest coins: 3  = 5 + 5 + 1" in out and "combinations: 11" in out and "ordered sequences: 218" in out
    assert main(["7", "2", "4"]) == 0 and "fewest coins: None" in capsys.readouterr().out
    assert main([]) == 2 and main(["x", "1"]) == 2 and main(["5", "0"]) == 2
