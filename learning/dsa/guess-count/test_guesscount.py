import pytest

from guesscount import HyperLogLog, hash64


def fill(n, p=12, prefix="u"):
    h = HyperLogLog(p)
    for i in range(n):
        h.add(f"{prefix}{i}")
    return h


def test_empty_is_zero():
    assert HyperLogLog().count() == 0


def test_duplicates_do_not_change_the_estimate():
    a = fill(1000)
    b = fill(1000)
    for _ in range(5):
        for i in range(1000):
            b.add(f"u{i}")
    assert a.registers == b.registers


def test_str_and_bytes_hash_identically():
    assert hash64("abc") == hash64(b"abc")


def test_hash_is_64_bit_and_deterministic():
    assert hash64("x") == hash64("x") and 0 <= hash64("x") < 2**64


@pytest.mark.parametrize("n", [10, 100, 1000, 10_000, 100_000])
def test_error_within_four_standard_errors(n):
    h = fill(n)
    assert abs(h.count() - n) / n <= 4 * h.standard_error  # p=12 -> SE 1.6%


def test_small_range_correction_is_exact_ish_for_few_items():
    assert round(fill(5).count()) == 5


def test_memory_is_fixed():
    assert len(fill(10).registers) == len(fill(50_000).registers) == 4096


def test_registers_never_decrease():
    h = HyperLogLog(8)
    prev = list(h.registers)
    for i in range(2000):
        h.add(str(i))
        assert all(a >= b for a, b in zip(h.registers, prev))
        prev = list(h.registers)


def test_merge_is_union_even_with_overlap():
    a = fill(5000, prefix="a")
    b = fill(5000, prefix="b")
    assert abs(a.merge(b).count() - 10_000) / 10_000 < 4 * a.standard_error
    c = fill(5000, prefix="a")  # identical to a: union must not double count
    assert a.merge(c).registers == a.registers


def test_merge_is_commutative_idempotent_and_pure():
    a, b = fill(300, prefix="a"), fill(300, prefix="b")
    ra, rb = list(a.registers), list(b.registers)
    assert a.merge(b).registers == b.merge(a).registers
    assert a.merge(a).registers == a.registers
    assert a.registers == ra and b.registers == rb


def test_merge_equals_sketch_of_union():
    a, b = fill(400, prefix="a"), fill(400, prefix="b")
    both = HyperLogLog(12)
    for i in range(400):
        both.add(f"a{i}"); both.add(f"b{i}")
    assert a.merge(b).registers == both.registers


def test_merge_precision_mismatch():
    with pytest.raises(ValueError):
        HyperLogLog(10).merge(HyperLogLog(12))


@pytest.mark.parametrize("p", [3, 19, 0, -1])
def test_invalid_precision(p):
    with pytest.raises(ValueError):
        HyperLogLog(p)


def test_higher_precision_is_more_accurate_on_average():
    def mean_err(p):
        errs = []
        for t in range(8):
            h = fill(20_000, p, prefix=f"t{t}-")
            errs.append(abs(h.count() - 20_000) / 20_000)
        return sum(errs) / len(errs)
    assert mean_err(14) < mean_err(6)


@pytest.mark.parametrize("p,alpha", [(4, 0.673), (5, 0.697), (6, 0.709)])
def test_alpha_constants_for_tiny_sketches(p, alpha):
    assert HyperLogLog(p)._alpha == alpha


def test_alpha_formula_for_large_sketches():
    assert HyperLogLog(10)._alpha == pytest.approx(0.7213 / (1 + 1.079 / 1024))


def test_rank_is_leftmost_one_position():
    h = HyperLogLog(4)
    import guesscount
    orig = guesscount.hash64
    try:
        guesscount.hash64 = lambda _: (3 << 60) | (1 << 59)  # idx=3, rest has leading 1 at first bit -> rank 1
        h.add("x"); assert h.registers[3] == 1
        guesscount.hash64 = lambda _: (3 << 60) | 1  # only the last bit set -> rank = 60
        h.add("y"); assert h.registers[3] == 60
        guesscount.hash64 = lambda _: (5 << 60)  # all zeros -> rank = 61 (max)
        h.add("z"); assert h.registers[5] == 61
    finally:
        guesscount.hash64 = orig


def test_standard_error_formula():
    assert HyperLogLog(12).standard_error == pytest.approx(1.04 / 64)
