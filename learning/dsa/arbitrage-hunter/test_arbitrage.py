import itertools
import random

import pytest

from arbitrage import brute_force_has_arbitrage, cycle_profit, find_arbitrage


def consistent(cs, rng, spread=0.0):
    """Rates derived from per-currency values -> no arbitrage when spread<=0 (a spread makes every loop lose)."""
    v = {c: rng.uniform(0.5, 5) for c in cs}
    return {(a, b): v[a] / v[b] * (1 - spread) for a, b in itertools.permutations(cs, 2)}


def test_classic_triangle_arbitrage():
    rates = {("USD", "EUR"): 0.9, ("EUR", "GBP"): 0.9, ("GBP", "USD"): 1.4, ("EUR", "USD"): 1.1, ("GBP", "EUR"): 1.1, ("USD", "GBP"): 0.7}
    cyc = find_arbitrage(rates)
    assert cyc and cyc[0] == cyc[-1] and cycle_profit(rates, cyc) > 1


def test_consistent_market_has_none():
    assert find_arbitrage(consistent("ABCD", random.Random(1))) is None


def test_market_with_spreads_has_none():
    assert find_arbitrage(consistent("ABCDE", random.Random(2), spread=0.01)) is None


def test_exact_break_even_loop_is_not_arbitrage():
    assert find_arbitrage({("A", "B"): 2.0, ("B", "A"): 0.5}) is None
    assert find_arbitrage({("A", "B"): 0.1, ("B", "C"): 0.3, ("C", "A"): 1 / 0.03}) is None  # float noise must not fire


def test_two_currency_arbitrage():
    cyc = find_arbitrage({("A", "B"): 2.0, ("B", "A"): 0.6})
    assert cyc[0] == cyc[-1] and set(cyc) == {"A", "B"}


def test_cycle_in_a_separate_component_is_found():
    rates = {("A", "B"): 1.0, ("X", "Y"): 2.0, ("Y", "Z"): 2.0, ("Z", "X"): 0.3}
    cyc = find_arbitrage(rates)
    assert cyc and set(cyc) == {"X", "Y", "Z"} and cycle_profit(rates, cyc) > 1


def test_profitable_cycle_unreachable_from_alphabetically_first_node_is_found():
    rates = {("A", "B"): 1.0, ("B", "C"): 3.0, ("C", "B"): 0.5}  # B<->C loop = 1.5x ; A only feeds in
    assert set(find_arbitrage(rates)) == {"B", "C"}


def test_returned_cycle_is_simple_and_uses_real_edges():
    rng = random.Random(5)
    for _ in range(30):
        rates = consistent("ABCDE", rng)
        k = rng.choice(list(rates)); rates[k] *= 1.5
        cyc = find_arbitrage(rates)
        assert cyc is not None
        assert len(set(cyc[:-1])) == len(cyc) - 1
        assert all(p in rates for p in zip(cyc, cyc[1:]))
        assert cycle_profit(rates, cyc) > 1


@pytest.mark.parametrize("seed", range(60))
def test_agrees_with_brute_force_on_random_graphs(seed):
    rng = random.Random(seed)
    cs = "ABCDE"[: rng.randint(2, 5)]
    rates = {(a, b): round(rng.uniform(0.3, 2.2), 2) for a, b in itertools.permutations(cs, 2) if rng.random() < 0.7}
    if not rates:
        return
    found = find_arbitrage(rates)
    assert (found is not None) == brute_force_has_arbitrage(rates)
    if found:
        assert cycle_profit(rates, found) > 1


def test_empty_and_single_edge():
    assert find_arbitrage({}) is None
    assert find_arbitrage({("A", "B"): 5.0}) is None


@pytest.mark.parametrize("bad", [0.0, -1.0, float("inf"), float("nan")])
def test_invalid_rates_rejected(bad):
    with pytest.raises(ValueError, match="positive and finite"):
        find_arbitrage({("A", "B"): bad})


def test_cycle_profit_validation():
    with pytest.raises(ValueError):
        cycle_profit({("A", "B"): 1.0}, ["A", "B"])
    with pytest.raises(ValueError):
        cycle_profit({("A", "B"): 1.0, ("B", "C"): 1.0}, ["A", "B", "C"])
    assert cycle_profit({("A", "B"): 2.0, ("B", "A"): 0.6}, ["A", "B", "A"]) == pytest.approx(1.2)


def test_self_loop_with_rate_above_one_is_arbitrage_and_below_one_is_not():
    cyc = find_arbitrage({("A", "A"): 1.5})
    assert cyc == ["A", "A"] and cycle_profit({("A", "A"): 1.5}, cyc) == 1.5
    assert find_arbitrage({("A", "A"): 0.9}) is None
    assert find_arbitrage({("A", "A"): 1.0}) is None
