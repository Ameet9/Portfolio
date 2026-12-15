import itertools
import math
import random
from collections import Counter
from fractions import Fraction

import pytest

from reservoir import (Reservoir, event_stream, naive_sample, reservoir_sample, reservoir_sample_one,
                       weighted_reservoir_sample)


class Scripted:
    """An 'rng' that replays chosen outcomes, so every random branch can be enumerated."""
    def __init__(self, picks): self.picks = list(picks)
    def randrange(self, n):
        v = self.picks.pop(0)
        assert 0 <= v < n
        return v


# ---------- exact proof by exhaustion (no sampling noise at all) ----------
@pytest.mark.parametrize("n,k", [(3, 1), (5, 2), (6, 3), (7, 3), (4, 4)])
def test_every_item_is_in_exactly_k_over_n_of_all_equally_likely_paths(n, k):
    """Algorithm R's random choices are j ~ Uniform[0, i) for i = k+1..n, so every combination of choices is equally likely.
    Enumerate ALL of them and count how often each item survives: it must be exactly k/n of the paths."""
    ranges = [range(i) for i in range(k + 1, n + 1)]
    paths = list(itertools.product(*ranges)) or [()]
    inclusion = Counter()
    for path in paths:
        sample = reservoir_sample(range(n), k, Scripted(path))
        assert len(sample) == k
        inclusion.update(sample)
    for item in range(n):
        assert Fraction(inclusion[item], len(paths)) == Fraction(k, n), (item, inclusion[item], len(paths))


def test_k1_survival_probability_by_hand_n3():
    """The brief's 3-item trace: P(item 1 survives) = 1 * 1/2 * 2/3 = 1/3. Enumerate the 2*3 = 6 paths of reservoir_sample_one."""
    class One:
        def __init__(self, p): self.p = list(p)
        def randrange(self, n): return self.p.pop(0)
    wins = Counter()
    for j2, j3 in itertools.product(range(2), range(3)):
        wins[reservoir_sample_one("abc", One([0, j2, j3]))] += 1       # first call is i=1 (always 0)
    assert wins == {"a": 2, "b": 2, "c": 2}                             # 2/6 each = 1/3


# ---------- basic behaviour ----------
def test_small_streams_and_edge_cases():
    assert reservoir_sample([], 3) == []
    assert sorted(reservoir_sample([1, 2], 5)) == [1, 2]               # k > n: everything
    assert sorted(reservoir_sample(range(5), 5)) == [0, 1, 2, 3, 4]
    assert reservoir_sample_one([]) is None and reservoir_sample_one([7]) == 7
    assert reservoir_sample([None, None], 2) == [None, None]            # None is a legitimate item
    for bad in (0, -1, 1.5, True, None):
        with pytest.raises(ValueError):
            reservoir_sample([1], bad)  # type: ignore[arg-type]


def test_sample_is_a_subset_without_duplicates_of_the_right_size():
    s = reservoir_sample(range(10_000), 50, random.Random(3))
    assert len(s) == len(set(s)) == 50 and set(s) <= set(range(10_000))


def test_works_on_a_generator_and_never_holds_more_than_k_items():
    res = Reservoir(10, random.Random(1))
    peak = 0
    for ev in event_stream(50_000):                                     # a generator: it cannot be indexed or re-read
        res.add(ev); peak = max(peak, len(res._items))
    assert peak == 10 and res.seen == 50_000 and len(res.sample()) == 10


def test_same_seed_same_sample_and_different_seed_differs():
    a = reservoir_sample(range(1000), 5, random.Random(7)); b = reservoir_sample(range(1000), 5, random.Random(7))
    assert a == b and a != reservoir_sample(range(1000), 5, random.Random(8))


def test_naive_baseline():
    assert naive_sample(list(range(10)), 3, random.Random(1)) == sorted(naive_sample(list(range(10)), 3, random.Random(1)))
    assert len(naive_sample([1, 2], 5)) == 2


# ---------- the plan's empirical fairness check (statistical) ----------
def bucket_counts(sampler, n, runs, buckets):
    size = n // buckets
    counts = [0] * buckets
    for r in range(runs):
        for item in sampler(r):
            counts[item // size] += 1
    return counts


def worst_z(counts, expected):
    sd = math.sqrt(expected)                 # counts are sums of many near-independent rare events: ~Poisson
    return max(abs(c - expected) / sd for c in counts)


def test_uniform_across_the_stream_k10_n1000_4000_runs():
    n, k, runs, buckets = 1000, 10, 4000, 20
    counts = bucket_counts(lambda r: reservoir_sample(range(n), k, random.Random(r)), n, runs, buckets)
    expected = runs * k / buckets                                      # 2000 per bucket
    assert worst_z(counts, expected) < 4.5, counts
    assert sum(counts) == runs * k


def test_the_fairness_check_has_power_a_biased_sampler_fails_it():
    """Common mistake: replace a random slot with a FIXED probability (here 1/2) instead of k/i. Recent items are over-represented."""
    def biased(r, n=1000, k=10):
        rng = random.Random(r); res = list(range(k))
        for i in range(k, n):
            if rng.random() < 0.5:
                res[rng.randrange(k)] = i
        return res
    counts = bucket_counts(biased, 1000, 1000, 20)
    assert worst_z(counts, 1000 * 10 / 20) > 20                         # wildly outside the band the real one stays inside
    assert counts[-1] > 5 * counts[0]


def test_first_k_items_do_not_get_a_head_start():
    counts = Counter()
    for r in range(3000):
        counts.update(reservoir_sample(range(100), 5, random.Random(r)))
    first, rest = sum(counts[i] for i in range(5)) / 5, sum(counts[i] for i in range(5, 100)) / 95
    assert abs(first - rest) / rest < 0.08


# ---------- weighted (A-Res) ----------
def test_weighted_k1_probability_is_proportional_to_weight():
    weights = [1, 2, 3, 4]; total = sum(weights); runs = 30_000; rng = random.Random(5)
    wins = Counter(weighted_reservoir_sample(zip("abcd", weights), 1, rng)[0] for _ in range(runs))
    for name, w in zip("abcd", weights):
        p = w / total; sd = math.sqrt(p * (1 - p) / runs)
        assert abs(wins[name] / runs - p) < 5 * sd, (name, wins[name] / runs, p)


def test_weighted_k2_matches_successive_sampling_exactly():
    """A-Res without replacement == draw one proportional to weight, remove it, draw again. Compare to the exact formula."""
    items, w = "abcd", {"a": 1, "b": 2, "c": 3, "d": 4}; W = sum(w.values()); runs = 40_000; rng = random.Random(9)
    seen = Counter(frozenset(weighted_reservoir_sample([(x, w[x]) for x in items], 2, rng)) for _ in range(runs))
    for x, y in itertools.combinations(items, 2):
        exact = w[x] / W * w[y] / (W - w[x]) + w[y] / W * w[x] / (W - w[y])
        sd = math.sqrt(exact * (1 - exact) / runs)
        assert abs(seen[frozenset((x, y))] / runs - exact) < 5 * sd, (x, y)


def test_equal_weights_reduce_to_a_uniform_sample():
    counts = Counter()
    for r in range(3000):
        counts.update(weighted_reservoir_sample(((i, 1.0) for i in range(20)), 4, random.Random(r)))
    expected = 3000 * 4 / 20
    assert max(abs(c - expected) for c in counts.values()) / math.sqrt(expected) < 4.5


def test_weighted_errors_weighted_log_stream_and_tiny_weights():
    for bad in (0, -1, float("nan"), float("inf"), "3", None):
        with pytest.raises(ValueError):
            weighted_reservoir_sample([("x", bad)], 1)
    events = ((e, 10.0 if e["level"] == "ERROR" else 1.0) for e in event_stream(20_000))
    s = weighted_reservoir_sample(events, 200, random.Random(1))
    err = sum(e["level"] == "ERROR" for e in s) / 200
    assert err > 0.5                                                    # errors are ~17% of events but 10x weighted: they dominate
    tiny = weighted_reservoir_sample([("a", 1e-300), ("b", 1e-300), ("c", 1.0)], 1, random.Random(0))
    assert tiny == ["c"]                                                # log-space keys: no underflow to 0 for tiny weights
