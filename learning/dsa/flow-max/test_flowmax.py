import itertools
import random

import pytest

from flowmax import edmonds_karp, main, parse_network

# CLRS figure 26.6, known answer 23
CLRS = [("s", "v1", 16), ("s", "v2", 13), ("v1", "v3", 12), ("v2", "v1", 4), ("v2", "v4", 14),
        ("v3", "v2", 9), ("v3", "t", 20), ("v4", "v3", 7), ("v4", "t", 4)]


def brute_min_cut(edges, s, t):
    nodes = sorted({n for u, v, _ in edges for n in (u, v)} - {s, t})
    best = None
    for r in range(len(nodes) + 1):
        for subset in itertools.combinations(nodes, r):
            side = {s, *subset}
            cap = sum(c for u, v, c in edges if u in side and v not in side)
            best = cap if best is None else min(best, cap)
    return best


def test_clrs_example():
    assert edmonds_karp(CLRS, "s", "t").max_flow == 23


def test_reverse_edges_are_required():
    # BFS first takes s-a-b-t (flow 1). The optimum 2 needs s-x-b then b->a (reverse of a->b),
    # a->y->t, i.e. it must UNDO the earlier use of a->b.
    edges = [("s", "a", 1), ("s", "x", 1), ("x", "b", 1), ("a", "b", 1),
             ("a", "y", 1), ("y", "t", 1), ("b", "t", 1)]
    r = edmonds_karp(edges, "s", "t")
    assert r.max_flow == 2
    assert r.augmentations == 2
    assert ("a", "b") not in r.flow  # flow through a->b was cancelled by the reverse edge


def test_disconnected_is_zero():
    r = edmonds_karp([("s", "a", 5), ("b", "t", 5)], "s", "t")
    assert r.max_flow == 0 and r.flow == {}


def test_parallel_edges_sum():
    assert edmonds_karp([("s", "t", 3), ("s", "t", 4)], "s", "t").max_flow == 7


def test_single_bottleneck_is_reported():
    r = edmonds_karp([("s", "a", 10), ("a", "b", 2), ("b", "t", 10)], "s", "t")
    assert r.max_flow == 2
    assert r.saturated == [("a", "b")]
    assert r.min_cut == [("a", "b")]


def test_flow_conservation_and_capacity():
    r = edmonds_karp(CLRS, "s", "t")
    caps = {(u, v): c for u, v, c in CLRS}
    assert all(0 < f <= caps[e] for e, f in r.flow.items())
    for node in {"v1", "v2", "v3", "v4"}:
        inflow = sum(f for (u, v), f in r.flow.items() if v == node)
        outflow = sum(f for (u, v), f in r.flow.items() if u == node)
        assert inflow == outflow
    assert sum(f for (u, _), f in r.flow.items() if u == "s") == r.max_flow


def test_min_cut_capacity_equals_max_flow():
    r = edmonds_karp(CLRS, "s", "t")
    caps = {(u, v): c for u, v, c in CLRS}
    assert sum(caps[e] for e in r.min_cut) == r.max_flow


@pytest.mark.parametrize("seed", range(40))
def test_matches_brute_force_min_cut(seed):
    rng = random.Random(seed)
    nodes = ["s", "t"] + [f"n{i}" for i in range(rng.randint(1, 5))]
    edges = [("s", "t", 0)] + [(u, v, rng.randint(0, 9)) for u in nodes for v in nodes
                               if u != v and v != "s" and u != "t" and rng.random() < 0.5]
    assert edmonds_karp(edges, "s", "t").max_flow == brute_min_cut(edges, "s", "t")


def test_validation():
    with pytest.raises(ValueError):
        edmonds_karp(CLRS, "s", "s")
    with pytest.raises(ValueError):
        edmonds_karp(CLRS, "s", "nope")
    with pytest.raises(ValueError):
        edmonds_karp([("a", "b", -1)], "a", "b")


def test_parse_network():
    assert parse_network("# c\ns a 3\n\na t 2  # inline\n") == [("s", "a", 3), ("a", "t", 2)]
    with pytest.raises(ValueError):
        parse_network("s a x")


def test_cli(tmp_path, capsys):
    f = tmp_path / "n.txt"
    f.write_text("\n".join(f"{u} {v} {c}" for u, v, c in CLRS))
    assert main([str(f), "s", "t"]) == 0
    assert "max flow s -> t: 23" in capsys.readouterr().out
    assert main([str(tmp_path / "missing.txt"), "s", "t"]) == 2
