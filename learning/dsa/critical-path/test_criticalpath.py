import random

import pytest

from criticalpath import CycleError, brute_force_longest, critical_path, gantt, schedule, topological_order

DIAMOND_D = {"A": 2, "B": 5, "C": 1, "D": 3}
DIAMOND_DEPS = {"B": ["A"], "C": ["A"], "D": ["B", "C"]}


def test_diamond_longer_branch_is_critical_shorter_has_slack():
    total, r = schedule(DIAMOND_D, DIAMOND_DEPS)
    assert total == 10  # A(2) + B(5) + D(3)
    assert [t for t, x in r.items() if x.critical] == ["A", "B", "D"]
    assert r["C"].slack == 4 and r["C"].earliest_start == 2 and r["C"].latest_start == 6
    assert critical_path(DIAMOND_D, DIAMOND_DEPS) == ["A", "B", "D"]


def test_chain_is_entirely_critical():
    total, r = schedule({"a": 1, "b": 2, "c": 3}, {"b": ["a"], "c": ["b"]})
    assert total == 6 and all(x.critical for x in r.values())


def test_independent_tasks_only_the_longest_is_critical():
    total, r = schedule({"x": 3, "y": 7, "z": 1})
    assert total == 7 and {t for t, v in r.items() if v.critical} == {"y"}
    assert r["x"].slack == 4 and r["z"].slack == 6


def test_forward_and_backward_values_hand_checked():
    d = {"A": 3, "B": 2, "C": 4, "D": 1}
    deps = {"C": ["A"], "D": ["B", "C"]}
    total, r = schedule(d, deps)
    assert total == 8
    assert (r["B"].earliest_start, r["B"].earliest_finish, r["B"].latest_start, r["B"].latest_finish) == (0, 2, 5, 7)
    assert (r["D"].earliest_start, r["D"].latest_start) == (7, 7)


def test_cycle_detected_with_names():
    with pytest.raises(CycleError, match="X.*Y|Y.*X"):
        schedule({"X": 1, "Y": 1, "Z": 1}, {"X": ["Y"], "Y": ["X"]})
    with pytest.raises(CycleError):
        schedule({"A": 1}, {"A": ["A"]})


def test_unknown_dependency_and_negative_duration_rejected():
    with pytest.raises(ValueError, match="unknown"):
        schedule({"A": 1}, {"A": ["nope"]})
    with pytest.raises(ValueError, match="negative"):
        schedule({"A": -1})


def test_empty_project():
    assert schedule({}) == (0, {})
    assert critical_path({}) == []


def test_zero_duration_milestone():
    total, r = schedule({"a": 2, "m": 0, "b": 3}, {"m": ["a"], "b": ["m"]})
    assert total == 5 and r["m"].critical


def test_duplicate_dependency_entries_are_harmless():
    total, _ = schedule({"a": 2, "b": 3}, {"b": ["a", "a"]})
    assert total == 5


def test_topological_order_respects_dependencies_and_is_deterministic():
    deps = {"c": ["a", "b"], "b": ["a"], "a": [], "d": []}
    order = topological_order(deps)
    assert order.index("a") < order.index("b") < order.index("c")
    assert order == topological_order(deps)


def test_gantt_marks_critical_tasks_and_alignment():
    total, r = schedule(DIAMOND_D, DIAMOND_DEPS)
    text = gantt(total, r)
    assert text.splitlines()[0] == "project length: 10"
    lines = {ln.split()[0]: ln for ln in text.splitlines()[1:]}
    assert "*" in lines["B"] and "*" not in lines["C"]
    assert lines["B"].endswith("|  #####") and lines["C"].endswith("|  =")


def random_dag(rng):
    n = rng.randint(1, 9)
    names = [f"t{i}" for i in range(n)]
    dur = {t: rng.randint(0, 9) for t in names}
    deps = {t: [names[j] for j in range(i) if rng.random() < 0.3] for i, t in enumerate(names)}
    return dur, deps


@pytest.mark.parametrize("seed", range(150))
def test_total_matches_brute_force_and_slack_invariants(seed):
    dur, deps = random_dag(random.Random(seed))
    total, r = schedule(dur, deps)
    assert total == brute_force_longest(dur, deps)
    assert all(x.slack >= 0 and x.latest_finish <= total and x.earliest_finish <= x.latest_finish for x in r.values())
    for t, x in r.items():
        assert all(r[d].earliest_finish <= x.earliest_start for d in deps[t])
        assert all(r[d].latest_finish <= x.latest_start for d in deps[t])
    assert any(x.critical for x in r.values()) or not r
    path = critical_path(dur, deps)
    if path:
        assert sum(dur[t] for t in path) == total
        assert all(a in deps[b] for a, b in zip(path, path[1:]))


def test_shuffled_input_order_does_not_change_results():
    rng = random.Random(3)
    dur, deps = random_dag(rng)
    items = list(dur.items())
    rng.shuffle(items)
    assert schedule(dict(items), deps)[0] == schedule(dur, deps)[0]


def test_self_dependency_is_named_as_such():
    with pytest.raises(CycleError, match="itself"):
        schedule({"A": 1}, {"A": ["A"]})


def test_topological_order_is_alphabetical_among_ready_tasks_regardless_of_input_order():
    assert topological_order({"b": [], "c": [], "a": []}) == ["a", "b", "c"]
    assert topological_order({"z": [], "y": ["z"], "x": []}) == ["x", "z", "y"]
