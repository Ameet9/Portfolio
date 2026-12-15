import math

import pytest

from bloom import BloomFilter, CountingBloomFilter, expected_fp_rate, optimal_params


def names(prefix, n):
    return [f"{prefix}{i}" for i in range(n)]


def test_bit_helpers_set_and_read_individual_bits():
    bf = BloomFilter(64, 1)
    for pos in (0, 1, 7, 8, 9, 63):
        assert bf._get_bit(pos) == 0
        bf._set_bit(pos)
        assert bf._get_bit(pos) == 1
    assert bf.bits_set() == 6
    assert bf._get_bit(2) == 0 and bf._get_bit(62) == 0         # neighbours untouched


def test_positions_are_k_values_in_range_and_deterministic():
    bf = BloomFilter(1000, 7)
    p = bf._positions("alice")
    assert len(p) == 7 and all(0 <= x < 1000 for x in p)
    assert p == bf._positions("alice") and p != bf._positions("bob")
    assert len(set(p)) >= 6                                    # double hashing spreads the positions


def test_no_false_negatives():
    bf = BloomFilter.for_capacity(10_000, 0.01)
    items = names("user", 10_000)
    bf.add_all(items)
    assert all(i in bf for i in items)


def test_empty_filter_contains_nothing():
    bf = BloomFilter(1024, 3)
    assert not any(n in bf for n in names("x", 1000))


def test_str_and_bytes_are_equivalent_and_other_types_rejected():
    bf = BloomFilter(1024, 3)
    bf.add("héllo")
    assert "héllo" in bf and "héllo".encode() in bf
    with pytest.raises(TypeError):
        bf.add(123)


@pytest.mark.parametrize("m,k", [(0, 1), (7, 1), (64, 0), (-1, 3)])
def test_invalid_parameters(m, k):
    with pytest.raises(ValueError):
        BloomFilter(m, k)


@pytest.mark.parametrize("n,p", [(0, 0.1), (10, 0), (10, 1), (10, 1.5), (-5, 0.1)])
def test_invalid_capacity_args(n, p):
    with pytest.raises(ValueError):
        optimal_params(n, p)


def test_optimal_params_match_the_formulas():
    m, k = optimal_params(1000, 0.01)
    assert m == math.ceil(-1000 * math.log(0.01) / math.log(2) ** 2)    # ~9586 bits
    assert k == round(m / 1000 * math.log(2)) == 7
    assert expected_fp_rate(m, k, 1000) == pytest.approx(0.01, rel=0.1)


@pytest.mark.parametrize("m_mult,k", [(1.0, 7), (2.0, 7), (0.5, 7), (1.0, 3)])
def test_measured_fp_rate_tracks_theory(m_mult, k):
    n = 3000
    m0, _ = optimal_params(n, 0.01)
    m = int(m0 * m_mult)
    bf = BloomFilter(m, k)
    bf.add_all(names("in", n))
    probes = 50_000
    measured = sum(x in bf for x in names("out", probes)) / probes
    theory = expected_fp_rate(m, k, n)
    assert measured == pytest.approx(theory, abs=max(0.004, theory * 0.25))


def test_more_bits_lowers_and_bad_k_raises_the_rate():
    n = 3000
    def fp(m, k):
        bf = BloomFilter(m, k); bf.add_all(names("in", n))
        return sum(x in bf for x in names("out", 30_000)) / 30_000
    m, k = optimal_params(n, 0.01)
    assert fp(2 * m, k) < fp(m, k) < fp(m // 2, k)
    assert fp(m, k) < fp(m, 1) and fp(m, k) < fp(m, 20)         # k=1 under-uses bits, k=20 saturates them


def test_estimated_items_recovers_the_count():
    bf = BloomFilter.for_capacity(5000, 0.01)
    bf.add_all(names("u", 5000))
    assert bf.estimated_items() == pytest.approx(5000, rel=0.05)
    assert 0.4 < bf.fill_ratio() < 0.6                          # optimal k fills about half the bits


def test_counting_filter_supports_removal_without_breaking_neighbours():
    cf = CountingBloomFilter(5000, 4)
    for n in names("a", 200):
        cf.add(n)
    assert cf.remove("a5") and "a5" not in cf
    assert all(n in cf for n in names("a", 200) if n != "a5")   # everyone else still present
    assert not cf.remove("never-added")


def test_counting_filter_duplicate_adds_need_matching_removes():
    cf = CountingBloomFilter(1000, 3)
    cf.add("x"); cf.add("x")
    cf.remove("x")
    assert "x" in cf
    cf.remove("x")
    assert "x" not in cf


def test_counting_filter_counters_saturate_instead_of_wrapping():
    cf = CountingBloomFilter(16, 1)
    for _ in range(300):
        cf.add("hot")
    assert max(cf.counters) == 255 and "hot" in cf
