import random

import pytest

from flightpath import brute_force_itinerary, check_euler_path, greedy_itinerary, reconstruct_itinerary


def T(s):
    return [tuple(x.split(">")) for x in s.split()]


def test_leetcode_examples():
    assert reconstruct_itinerary(T("MUC>LHR JFK>MUC SFO>SJC LHR>SFO")) == ["JFK", "MUC", "LHR", "SFO", "SJC"]
    assert reconstruct_itinerary(T("JFK>SFO JFK>ATL SFO>ATL ATL>JFK ATL>SFO")) == ["JFK", "ATL", "JFK", "SFO", "ATL", "SFO"]


def test_greedy_fails_where_hierholzer_succeeds():
    t = T("JFK>KUL JFK>NRT NRT>JFK")  # greedy picks KUL first and strands NRT>JFK
    assert greedy_itinerary(t) == ["JFK", "KUL"]
    assert reconstruct_itinerary(t) == ["JFK", "NRT", "JFK", "KUL"]


def test_no_tickets():
    assert reconstruct_itinerary([]) == ["JFK"]


def test_duplicate_tickets_are_each_used():
    assert reconstruct_itinerary(T("JFK>A A>JFK JFK>A A>JFK")) == ["JFK", "A", "JFK", "A", "JFK"]


def test_self_loop():
    assert reconstruct_itinerary(T("JFK>JFK JFK>A")) == ["JFK", "JFK", "A"]


def test_itinerary_length_is_tickets_plus_one():
    t = T("JFK>A A>B B>JFK JFK>C")
    assert len(reconstruct_itinerary(t)) == len(t) + 1


def test_degree_condition_failures():
    with pytest.raises(ValueError):
        reconstruct_itinerary(T("JFK>A JFK>B"))       # two dead ends
    with pytest.raises(ValueError):
        reconstruct_itinerary(T("A>B B>A"))           # JFK not present: start has no tickets, A->B is unreachable
    with pytest.raises(ValueError):
        reconstruct_itinerary(T("A>JFK JFK>B"))       # path must start at A, not JFK


def test_disconnected_component_detected():
    with pytest.raises(ValueError):
        reconstruct_itinerary(T("JFK>A A>JFK X>Y Y>X"))  # degrees balanced but X,Y unreachable


def test_check_euler_path_cases():
    assert check_euler_path(T("A>B B>C"), "A")
    assert not check_euler_path(T("A>B B>C"), "B")  # start node has wrong degree
    assert check_euler_path(T("A>B B>A"), "A")      # circuit
    assert not check_euler_path(T("A>B A>C"), "A")


def test_custom_start():
    assert reconstruct_itinerary(T("A>B B>C"), start="A") == ["A", "B", "C"]


def test_long_chain_does_not_hit_recursion_limit():
    n = 20_000
    t = [(f"N{i:06d}", f"N{i+1:06d}") for i in range(n)]
    r = reconstruct_itinerary(t, start="N000000")
    assert len(r) == n + 1 and r[-1] == f"N{n:06d}"


@pytest.mark.parametrize("seed", range(120))
def test_matches_brute_force_on_random_ticket_sets(seed):
    rng = random.Random(seed)
    airports = ["JFK", "A", "B", "C", "D"][: rng.randint(2, 5)]
    # build a valid itinerary by random walk (guarantees a solution) or use random tickets (usually none)
    if seed % 3:
        cur, tickets = "JFK", []
        for _ in range(rng.randint(1, 9)):
            nxt = rng.choice(airports)
            tickets.append((cur, nxt)); cur = nxt
        rng.shuffle(tickets)
    else:
        tickets = [(rng.choice(airports), rng.choice(airports)) for _ in range(rng.randint(1, 7))]
    expected = brute_force_itinerary(tickets)
    if expected is None:
        with pytest.raises(ValueError):
            reconstruct_itinerary(tickets)
    else:
        assert reconstruct_itinerary(tickets) == expected
