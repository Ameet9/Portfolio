import random

import pytest

from taskmatcher import brute_force_size, max_matching, min_vertex_cover


def valid(n_tasks, can_do, m):
    tasks = list(m.values())
    return len(set(tasks)) == len(tasks) and all(t in can_do[w] for w, t in m.items())


def test_empty_and_no_edges():
    assert max_matching(0, 0, []) == {}
    assert max_matching(3, 3, [[], [], []]) == {}


def test_perfect_matching_needing_reassignment():
    # w0 wants t0 or t1, w1 only t0: greedy gives w0->t0 and strands w1.
    m = max_matching(2, 2, [[0, 1], [0]])
    assert len(m) == 2 and m == {0: 1, 1: 0}


def test_more_workers_than_tasks():
    can_do = [[0], [0], [0]]
    m = max_matching(3, 1, can_do)
    assert len(m) == 1 and valid(1, can_do, m)


def test_long_augmenting_chain_does_not_recurse():
    n = 3000   # w_i can do t_i or t_{i+1}; processing order forces a long chain
    can_do = [[i + 1, i] for i in range(n)]
    m = max_matching(n, n + 1, can_do)
    assert len(m) == n and valid(n + 1, can_do, m)


def test_matches_brute_force_and_konig_cover_on_random_graphs():
    rng = random.Random(11)
    for _ in range(500):
        nw, nt = rng.randint(0, 7), rng.randint(0, 7)
        can_do = [rng.sample(range(nt), rng.randint(0, nt)) if nt else [] for _ in range(nw)]
        m = max_matching(nw, nt, can_do)
        assert valid(nt, can_do, m)
        assert len(m) == brute_force_size(nw, nt, can_do), can_do
        cw, ct = min_vertex_cover(nw, nt, can_do, m)
        assert len(cw) + len(ct) == len(m)                       # Konig: |cover| == |matching|
        assert all(w in cw or t in ct for w in range(nw) for t in can_do[w])   # it is a cover


def test_duplicate_edges_are_harmless():
    assert len(max_matching(2, 2, [[0, 0, 0], [0, 1, 1]])) == 2


def test_bad_input_rejected():
    with pytest.raises(ValueError):
        max_matching(2, 2, [[0]])
    with pytest.raises(ValueError):
        max_matching(1, 2, [[2]])
    with pytest.raises(ValueError):
        max_matching(1, 2, [[-1]])
