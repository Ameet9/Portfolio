import collections
import math
import random

import pytest

from trendtrack import CountMinSketch, TopK


def zipf_stream(rng, n_events, n_items, s=1.1):
    weights = [1 / (i + 1) ** s for i in range(n_items)]
    return rng.choices([f"/ep{i}" for i in range(n_items)], weights=weights, k=n_events)


def test_never_underestimates_and_total_is_exact():
    rng = random.Random(1)
    stream = zipf_stream(rng, 20_000, 2_000)
    truth = collections.Counter(stream)
    cms = CountMinSketch(width=64, depth=4)          # deliberately tiny so collisions are common
    for x in stream:
        cms.add(x)
    assert cms.total == len(stream)
    assert all(cms.estimate(k) >= v for k, v in truth.items())
    assert any(cms.estimate(k) > v for k, v in truth.items())       # and collisions really did happen


def test_exact_when_there_are_no_collisions():
    cms = CountMinSketch(width=100_000, depth=5)
    truth = collections.Counter()
    for i in range(300):
        for _ in range(i % 7 + 1):
            cms.add(f"k{i}"); truth[f"k{i}"] += 1
    assert all(cms.estimate(k) == v for k, v in truth.items())


def test_unseen_item_estimates_zero_in_an_empty_sketch():
    assert CountMinSketch(10, 3).estimate("nope") == 0


def test_error_bound_holds_empirically():
    """P(estimate - true > eps*N) <= delta. Check the violation rate over all distinct items."""
    eps, delta = 0.01, 0.05
    rng = random.Random(2)
    stream = zipf_stream(rng, 30_000, 3_000)
    truth = collections.Counter(stream)
    cms = CountMinSketch.from_error(eps, delta)
    for x in stream:
        cms.add(x)
    bad = sum(cms.estimate(k) - v > eps * len(stream) for k, v in truth.items())
    assert bad / len(truth) <= delta


def test_from_error_dimensions():
    cms = CountMinSketch.from_error(0.01, 0.01)
    assert cms.width == math.ceil(math.e / 0.01) and cms.depth == math.ceil(math.log(100))


def test_conservative_update_is_never_worse_and_never_underestimates():
    rng = random.Random(3)
    stream = zipf_stream(rng, 20_000, 2_000)
    truth = collections.Counter(stream)
    plain, cons = CountMinSketch(128, 4), CountMinSketch(128, 4, conservative=True)
    for x in stream:
        plain.add(x); cons.add(x)
    for k, v in truth.items():
        assert v <= cons.estimate(k) <= plain.estimate(k)
    err = lambda c: sum(c.estimate(k) - v for k, v in truth.items())
    assert err(cons) < err(plain)


def test_merge_equals_sketch_of_both_streams():
    rng = random.Random(4)
    a, b = zipf_stream(rng, 5_000, 500), zipf_stream(rng, 5_000, 500)
    sa, sb, both = (CountMinSketch(256, 4, seed=7) for _ in range(3))
    for x in a: sa.add(x); both.add(x)
    for x in b: sb.add(x); both.add(x)
    sa.merge(sb)
    assert sa.table == both.table and sa.total == both.total


def test_merge_requires_matching_shape():
    with pytest.raises(ValueError):
        CountMinSketch(10, 3).merge(CountMinSketch(11, 3))
    with pytest.raises(ValueError):
        CountMinSketch(10, 3, seed=1).merge(CountMinSketch(10, 3, seed=2))
    with pytest.raises(ValueError):
        CountMinSketch(10, 3, conservative=True).merge(CountMinSketch(10, 3))


def test_seed_changes_hashing_and_is_deterministic():
    a, b, c = CountMinSketch(50, 3, seed=1), CountMinSketch(50, 3, seed=1), CountMinSketch(50, 3, seed=2)
    assert a._cols("x") == b._cols("x") and a._cols("x") != c._cols("x")


def test_columns_are_spread_roughly_uniformly():
    cms = CountMinSketch(20, 1)
    counts = collections.Counter(cms._cols(f"item{i}")[0] for i in range(20_000))
    assert max(counts.values()) < 1.3 * 20_000 / 20 and min(counts.values()) > 0.7 * 20_000 / 20


def test_item_types_do_not_collide_and_bad_types_rejected():
    cms = CountMinSketch(10_000, 4)
    cms.add("1"); cms.add(1); cms.add(b"1")
    assert cms.estimate("1") == cms.estimate(1) == cms.estimate(b"1") == 1
    with pytest.raises(TypeError):
        cms.add(1.5)
    with pytest.raises(TypeError):
        cms.add(True)


@pytest.mark.parametrize("bad", [(0, 3), (3, 0), (-1, 3), (1.5, 3)])
def test_bad_dimensions(bad):
    with pytest.raises(ValueError):
        CountMinSketch(*bad)


@pytest.mark.parametrize("bad", [-1, 1.5, True, None])
def test_bad_counts(bad):
    with pytest.raises(ValueError):
        CountMinSketch(10, 2).add("x", bad)


def test_weighted_add():
    cms = CountMinSketch(10_000, 4)
    cms.add("x", 5); cms.add("x", 0); cms.add("x", 2)
    assert cms.estimate("x") == 7 and cms.total == 7


def test_topk_recovers_the_true_heavy_hitters_on_skewed_data():
    rng = random.Random(5)
    stream = zipf_stream(rng, 50_000, 5_000)
    truth = collections.Counter(stream)
    tk = TopK(10, CountMinSketch.from_error(0.002, 0.01))
    for x in stream:
        tk.add(x)
    got = [item for item, _ in tk.top()]
    want = [item for item, _ in truth.most_common(10)]
    assert len(set(got) & set(want)) >= 9
    assert all(est >= truth[item] for item, est in tk.top())          # estimates never undercount


def test_topk_bounded_size_and_small_streams():
    tk = TopK(3, CountMinSketch(1000, 4))
    for i in range(500):
        tk.add(f"u{i}")
    assert len(tk.cand) <= 3 and len(tk.heap) <= 8 * 3 + 64 + 1
    t2 = TopK(5, CountMinSketch(1000, 4))
    t2.add("a"); t2.add("a"); t2.add("b")
    assert t2.top() == [("a", 2), ("b", 1)]
    with pytest.raises(ValueError):
        TopK(0, CountMinSketch(10, 2))


def test_memory_is_fixed_regardless_of_distinct_items():
    cms = CountMinSketch(1000, 4)
    before = cms.memory_bytes()
    for i in range(20_000):
        cms.add(f"distinct{i}")
    assert cms.memory_bytes() == before == 8 * 1000 * 4
