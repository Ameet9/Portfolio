import random

import pytest

from shiftmax import Job, brute_force, greedy_earliest_finish, schedule


def no_overlap(js):
    s = sorted(js, key=lambda j: j.start)
    return all(a.end <= b.start for a, b in zip(s, s[1:]))


def test_empty_and_single():
    assert schedule([]) == (0.0, [])
    w, c = schedule([Job(0, 1, 5, "a")])
    assert w == 5 and [j.name for j in c] == ["a"]


def test_touching_jobs_are_compatible():
    w, c = schedule([Job(0, 2, 3), Job(2, 4, 4)])
    assert w == 7 and len(c) == 2


def test_overlapping_picks_heavier():
    w, c = schedule([Job(0, 10, 100, "big"), Job(0, 5, 10, "a"), Job(5, 10, 10, "b")])
    assert w == 100 and [j.name for j in c] == ["big"]


def test_greedy_earliest_finish_is_wrong_with_weights():
    jobs = [Job(0, 3, 1, "short-cheap"), Job(1, 5, 50, "long-rich")]
    assert greedy_earliest_finish(jobs)[0] == 1
    assert schedule(jobs)[0] == 50


def test_chosen_jobs_do_not_overlap_and_sum_matches():
    rng = random.Random(1)
    jobs = [Job(s := rng.uniform(0, 50), s + rng.uniform(0.5, 8), rng.randint(1, 20)) for _ in range(200)]
    w, c = schedule(jobs)
    assert no_overlap(c) and w == pytest.approx(sum(j.weight for j in c))


def test_matches_brute_force_on_random_small_inputs():
    rng = random.Random(7)
    for _ in range(400):
        n = rng.randint(0, 11)
        jobs = []
        for _ in range(n):
            s = rng.randint(0, 12)
            jobs.append(Job(s, s + rng.randint(1, 6), rng.randint(0, 9)))
        assert schedule(jobs)[0] == brute_force(jobs), jobs


def test_zero_weight_jobs_and_ties_in_end_time():
    jobs = [Job(0, 4, 0), Job(1, 4, 0), Job(4, 6, 2)]
    assert schedule(jobs)[0] == 2


def test_input_not_mutated_and_order_independent():
    jobs = [Job(0, 3, 4), Job(3, 6, 5), Job(1, 5, 7)]
    snapshot = list(jobs)
    a = schedule(jobs)[0]
    assert jobs == snapshot
    assert schedule(list(reversed(jobs)))[0] == a == 9


@pytest.mark.parametrize("bad", [Job(5, 5, 1), Job(6, 5, 1), Job(0, 1, -1)])
def test_invalid_jobs_rejected(bad):
    with pytest.raises(ValueError):
        schedule([bad])
