import random

import pytest

from jitter import (STRATEGIES, ascii_histogram, decorrelated_jitter, equal_jitter, exponential, fixed, full_jitter,
                    simulate)

R = random.Random


def test_fixed_and_exponential_are_deterministic_and_capped():
    assert [fixed(1.0)(a, 0, R(0)) for a in range(3)] == [1.0, 1.0, 1.0]
    e = exponential(0.1, cap=1.0)
    assert [e(a, 0, R(0)) for a in range(6)] == pytest.approx([0.1, 0.2, 0.4, 0.8, 1.0, 1.0])
    assert fixed(5.0, cap=2.0)(0, 0, R(0)) == 2.0


def test_full_jitter_stays_in_zero_to_ceiling_and_actually_varies():
    f = full_jitter(0.1, cap=10.0)
    xs = [f(3, 0, R(i)) for i in range(200)]
    assert all(0 <= x <= 0.8 for x in xs)
    assert max(xs) > 0.6 and min(xs) < 0.2  # covers the range, not a constant


def test_equal_jitter_guarantees_half_the_ceiling():
    f = equal_jitter(0.1, cap=10.0)
    xs = [f(3, 0, R(i)) for i in range(200)]
    assert all(0.4 <= x <= 0.8 for x in xs)
    assert max(xs) - min(xs) > 0.2


def test_decorrelated_depends_on_previous_delay_and_respects_cap_and_floor():
    f = decorrelated_jitter(0.1, cap=5.0)
    for i in range(200):
        x = f(1, 1.0, R(i))
        assert 0.1 <= x <= 3.0
    assert max(f(9, 100.0, R(i)) for i in range(200)) <= 5.0
    assert all(f(0, 0.0, R(i)) <= 0.3 for i in range(200))  # no history: behaves like prev = base
    assert max(f(1, 2.0, R(i)) for i in range(200)) > max(f(1, 0.2, R(i)) for i in range(200))


def test_registry_has_all_five_strategies():
    assert set(STRATEGIES) == {"fixed", "exponential", "full", "equal", "decorrelated"}
    assert all(callable(make()) for make in STRATEGIES.values())


def test_simulation_is_deterministic_per_seed_and_differs_across_seeds():
    a = simulate(full_jitter(), "full", seed=1)
    b = simulate(full_jitter(), "full", seed=1)
    c = simulate(full_jitter(), "full", seed=2)
    assert a == b and a.histogram != c.histogram


def test_without_contention_everyone_succeeds_first_try():
    r = simulate(fixed(), clients=10, capacity_per_bucket=100)
    assert (r.successes, r.gave_up, r.total_requests, r.mean_attempts, r.peak_per_bucket, r.retry_peak) == (10, 0, 10, 1.0, 10, 0)


def test_fixed_delay_herd_hits_the_server_in_lockstep():
    r = simulate(fixed(1.0), "fixed", clients=200, capacity_per_bucket=50, max_attempts=6)
    # 200 clients, 50 served per bucket: the 150 left all retry at exactly t=1.0, then 100 at t=2.0, ...
    assert r.histogram[0] == 200 and r.histogram[10] == 150 and r.histogram[20] == 100 and r.histogram[30] == 50
    assert r.peak_per_bucket == 200


def test_exponential_without_jitter_is_still_synchronised():
    r = simulate(exponential(0.5), "exp", clients=200, capacity_per_bucket=50, max_attempts=8)
    assert r.peak_per_bucket == 200
    assert sorted(set(r.histogram.values()), reverse=True)[:3] == [200, 150, 100]  # whole herd retries together each round


@pytest.mark.parametrize("name", ["full", "equal", "decorrelated"])
def test_jitter_strategies_flatten_the_retry_herd(name):
    herd = simulate(exponential(0.5), "exp", clients=200, capacity_per_bucket=50, max_attempts=8, seed=3)
    jit = simulate(STRATEGIES[name](0.5), name, clients=200, capacity_per_bucket=50, max_attempts=8, seed=3)
    assert herd.retry_peak == 150  # the 150 rejected clients all retry in the same bucket
    assert jit.retry_peak < herd.retry_peak
    assert jit.total_requests < herd.total_requests
    assert jit.finish_time < herd.finish_time


def test_first_burst_is_identical_for_every_strategy_so_peak_alone_is_misleading():
    peaks = {n: simulate(make(0.5), n, clients=200, capacity_per_bucket=50, seed=3).histogram[0] for n, make in STRATEGIES.items() if n != "fixed"}
    assert all(p >= 200 for p in peaks.values())


def test_full_jitter_needs_fewer_requests_and_nobody_gives_up_when_capacity_is_scarce():
    fx = simulate(fixed(0.1), clients=200, capacity_per_bucket=20, max_attempts=10, seed=0)
    fj = simulate(full_jitter(0.5), clients=200, capacity_per_bucket=20, max_attempts=10, seed=0)
    assert fj.total_requests < fx.total_requests and fj.gave_up < fx.gave_up


def test_outage_blocks_everything_until_it_ends_then_clients_recover():
    r = simulate(full_jitter(0.2, cap=2.0), "full", clients=50, capacity_per_bucket=1000, outage_until=2.0, max_attempts=30, seed=4)
    assert r.successes == 50 and r.gave_up == 0
    assert all(b >= 0 for b in r.histogram) and r.finish_time >= 2.0


def test_clients_give_up_after_max_attempts_and_total_requests_add_up():
    r = simulate(fixed(0.1), clients=10, capacity_per_bucket=0, max_attempts=3)
    assert (r.successes, r.gave_up, r.total_requests) == (0, 10, 30)
    assert r.mean_attempts == 3.0


def test_zero_clients_and_validation():
    r = simulate(fixed(), clients=0)
    assert (r.total_requests, r.mean_attempts, r.peak_per_bucket, r.retry_peak) == (0, 0.0, 0, 0)
    for kw in ({"clients": -1}, {"bucket": 0}, {"max_attempts": 0}, {"capacity_per_bucket": -1}):
        with pytest.raises(ValueError):
            simulate(fixed(), **kw)


def test_ascii_histogram_shape():
    r = simulate(fixed(1.0), clients=100, capacity_per_bucket=50, max_attempts=3)
    text = ascii_histogram(r)
    lines = text.splitlines()
    assert lines[0].startswith("  0.0s |") and lines[0].endswith(" 100")
    assert len(lines[0].split("|")[1].split()[0]) == 40  # the biggest bucket gets the full bar
    assert len(lines) == len(r.histogram)


def test_caps_apply_to_full_and_equal_jitter_at_large_attempts():
    assert all(full_jitter(0.1, cap=2.0)(30, 0, R(i)) <= 2.0 for i in range(50))
    assert all(1.0 <= equal_jitter(0.1, cap=2.0)(30, 0, R(i)) <= 2.0 for i in range(50))


def test_decorrelated_range_uses_a_factor_of_three_and_a_floor_of_base():
    xs = [decorrelated_jitter(0.1, cap=100.0)(1, 2.0, R(i)) for i in range(300)]
    assert max(xs) > 5.0 and min(xs) >= 0.1  # up to 3 * previous (=6.0), never below base
    ys = [decorrelated_jitter(0.1, cap=100.0)(0, 0.0, R(i)) for i in range(300)]
    assert min(ys) >= 0.1 and max(ys) <= 0.3 + 1e-9


def test_simulator_hands_each_strategy_the_previous_delay_and_attempt_number():
    seen = []

    def recorder(attempt, prev, rng):
        seen.append((attempt, prev))
        return 0.5 * (attempt + 1)

    simulate(recorder, clients=1, capacity_per_bucket=0, max_attempts=4)
    assert seen == [(0, 0.0), (1, 0.5), (2, 1.0)]


def test_histogram_prints_at_most_max_rows_and_defaults_to_twelve():
    r = simulate(fixed(0.1), clients=50, capacity_per_bucket=1, max_attempts=30)
    assert len(r.histogram) > 12
    assert len(ascii_histogram(r).splitlines()) == 12
    assert len(ascii_histogram(r, max_rows=3).splitlines()) == 3
