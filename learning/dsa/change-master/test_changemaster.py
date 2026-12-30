import itertools
import random
from collections import deque

import pytest

from changemaster import (INF, main, min_coins, min_coins_brute, min_coins_memo, permutations_count, ways)


def bfs_min(amount, coins):
    """Independent oracle: shortest path in the graph amount -> amount - coin."""
    seen, q = {amount}, deque([(amount, 0)])
    while q:
        a, d = q.popleft()
        if a == 0:
            return d
        for c in set(coins):
            if a - c >= 0 and a - c not in seen:
                seen.add(a - c); q.append((a - c, d + 1))
    return -1


def enumerate_combos(amount, coins):
    coins = sorted(set(coins)); out = []
    def go(i, rem, cur):
        if rem == 0: out.append(tuple(cur)); return
        if i == len(coins): return
        k = 0
        while k * coins[i] <= rem:
            go(i + 1, rem - k * coins[i], cur + [coins[i]] * k); k += 1
    go(0, amount, [])
    return out


def test_us_coins_and_the_classic_greedy_trap():
    n, used = min_coins(93, [1, 5, 10, 25]); assert (n, sum(used)) == (8, 93)
    n, used = min_coins(6, [1, 3, 4]); assert (n, sorted(used)) == (2, [3, 3])      # greedy would take 4+1+1 = 3 coins


def test_impossible_and_zero_and_exact():
    assert min_coins(3, [2]) == (-1, []) and min_coins_brute(3, [2]) == -1 and min_coins_memo(3, [2]) == -1
    assert min_coins(0, [5]) == (0, [])
    assert min_coins(7, [7]) == (1, [7])


@pytest.mark.parametrize("seed", range(150))
def test_all_min_coin_methods_agree_with_a_bfs_oracle(seed):
    rng = random.Random(seed)
    coins = [rng.randint(1, 12) for _ in range(rng.randint(1, 4))]
    amount = rng.randint(0, 30)
    expected = bfs_min(amount, coins)
    n, used = min_coins(amount, coins)
    assert n == expected == min_coins_memo(amount, coins)
    if amount <= 22:
        assert min_coins_brute(amount, coins) == expected
    if n >= 0:
        assert sum(used) == amount and len(used) == n and set(used) <= set(coins)       # reconstruction is a real solution
    else:
        assert used == []


@pytest.mark.parametrize("seed", range(80))
def test_ways_counts_combinations_exactly_like_enumeration(seed):
    rng = random.Random(seed)
    coins = [rng.randint(1, 8) for _ in range(rng.randint(1, 4))]
    amount = rng.randint(0, 25)
    assert ways(amount, coins) == len(enumerate_combos(amount, coins))


def test_loop_order_is_the_difference_between_combinations_and_permutations():
    assert ways(4, [1, 2]) == 3                       # {1111, 112, 22}
    assert permutations_count(4, [1, 2]) == 5         # 1111, 112, 121, 211, 22
    assert ways(5, [1, 2, 5]) == 4 and permutations_count(3, [1, 2]) == 3
    # permutations of a combination multiply: check against itertools for a small case
    seqs = {p for k in range(1, 7) for p in itertools.product([1, 2, 3], repeat=k) if sum(p) == 6}
    assert permutations_count(6, [1, 2, 3]) == len(seqs)


def test_ways_edge_cases():
    assert ways(0, [3]) == 1                          # one way to make nothing: use no coins
    assert ways(3, [2]) == 0
    assert ways(10, [10]) == 1


def test_duplicates_in_coins_do_not_change_answers():
    assert ways(11, [1, 5, 5, 10, 1]) == ways(11, [1, 5, 10]) and min_coins(11, [5, 5, 1, 1]) == min_coins(11, [1, 5])


@pytest.mark.parametrize("amount,coins", [(-1, [1]), (10, []), (10, [0]), (10, [-2, 1]), (10, [1.5]), (True, [1]), (10**8, [1]), (5, [True])])
def test_validation(amount, coins):
    for f in (min_coins, ways, permutations_count, min_coins_brute):
        with pytest.raises(ValueError):
            f(amount, coins)


def test_large_amounts_are_fast_with_the_table_and_refused_by_the_memo_depth_guard():
    n, used = min_coins(100_000, [1, 7, 13, 101])
    assert sum(used) == 100_000 and n == len(used)
    with pytest.raises(ValueError, match="table"):
        min_coins_memo(5000, [1, 2])


def test_brute_force_really_is_exponential():
    import time
    t = time.perf_counter(); min_coins_brute(20, [1, 2, 5]); a = time.perf_counter() - t
    t = time.perf_counter(); min_coins_brute(28, [1, 2, 5]); b = time.perf_counter() - t
    assert b > 10 * a


def test_cli(capsys):
    assert main(["--amount", "93", "--coins", "1,5,10,25"]) == 0
    out = capsys.readouterr().out
    assert "minimum coins: 8" in out and "distinct ways" in out
    assert main(["--amount", "3", "--coins", "2"]) == 1
    assert main(["--amount", "3", "--coins", "0"]) == 2
    assert main(["--amount", "30", "--coins", "1,5,10", "--compare"]) == 0 and "brute force" in capsys.readouterr().out
