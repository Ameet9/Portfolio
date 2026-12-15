import itertools
import math
import os
import random
import struct
import zlib
from collections import Counter

import pytest

from huffman import (HEADER, MAGIC, HuffmanError, average_code_length, build_tree, canonical_codes, code_lengths,
                     codes_from_tree, compress, decode_with_tree, decompress, entropy_bits_per_symbol)

R = random.Random(2026)


def lens(data): return code_lengths(build_tree(Counter(data)))


# ---------- round trip ----------
@pytest.mark.parametrize("data", [
    b"", b"a", b"aaaaaaaa", b"ab", b"abracadabra", b"\x00", b"\x00\xff" * 50, bytes(range(256)), bytes(range(256)) * 3,
    "héllo wörld, 日本語 text ✓".encode(), b"the quick brown fox " * 200, os.urandom(5000),
])
def test_roundtrip_is_byte_exact(data):
    assert decompress(compress(data)) == data


def test_roundtrip_on_random_inputs_of_every_shape():
    for _ in range(400):
        alphabet = R.randint(1, 40)
        data = bytes(R.choice(range(alphabet)) if R.random() < 0.8 else R.randrange(256) for _ in range(R.randint(0, 300)))
        assert decompress(compress(data)) == data


def test_deterministic_output_for_the_same_input():
    data = b"mississippi river" * 20
    assert compress(data) == compress(data)


def test_single_symbol_files_still_get_a_one_bit_code():
    blob = compress(b"z" * 1000)
    assert decompress(blob) == b"z" * 1000 and len(blob) < HEADER.size + 2 + 130


# ---------- the tree and codes ----------
def test_codes_are_prefix_free_and_complete():
    for data in (b"abracadabra", b"aaabbc", os.urandom(2000), bytes(range(256))):
        codes = canonical_codes(lens(data))
        words = [format(c, f"0{l}b") for c, l in codes.values()]
        assert not any(a != b and b.startswith(a) for a in words for b in words)           # no code is a prefix of another
        assert len(codes) == 1 or math.isclose(sum(2.0 ** -l for _, l in codes.values()), 1.0)   # Kraft equality: no wasted code space


def test_canonical_codes_have_the_same_lengths_as_the_tree():
    data = b"how much wood would a woodchuck chuck"
    tree = build_tree(Counter(data))
    assert {s: len(c) for s, c in codes_from_tree(tree).items()} == lens(data)


def test_frequent_symbols_get_codes_no_longer_than_rare_ones():
    freq = Counter(b"aaaaaaaabbbbccd")
    L = lens(b"aaaaaaaabbbbccd")
    for x, y in itertools.permutations(freq, 2):
        if freq[x] > freq[y]:
            assert L[x] <= L[y]


def test_tie_breaking_never_compares_nodes():
    """Many equal frequencies: without the unique id in the heap tuple this raises TypeError."""
    assert decompress(compress(bytes(range(256)))) == bytes(range(256))
    assert sorted(lens(b"abcdefgh").values()) == [3] * 8


def test_textbook_tree_walk_decoder_agrees_with_the_canonical_decoder():
    data = b"she sells sea shells by the sea shore"
    tree = build_tree(Counter(data))
    table = codes_from_tree(tree)
    bits = "".join(table[b] for b in data)
    assert decode_with_tree(bits, tree, len(data)) == data
    assert decode_with_tree("", None, 0) == b""
    assert decode_with_tree("0" * 5, build_tree(Counter(b"x")), 5) == b"xxxxx"


# ---------- optimality (the greedy-correctness claim, checked) ----------
def brute_force_best_cost(freqs):
    """Minimum of sum(f_i * l_i) over ALL length assignments that satisfy Kraft's inequality (sum 2^-l <= 1). Tiny alphabets only."""
    n, best = len(freqs), None
    for ls in itertools.product(range(1, n + 1), repeat=n):
        if sum(2.0 ** -l for l in ls) <= 1 + 1e-12:
            cost = sum(f * l for f, l in zip(freqs, ls))
            best = cost if best is None or cost < best else best
    return best


def test_huffman_cost_equals_the_brute_force_optimum_on_small_alphabets():
    for _ in range(150):
        n = R.randint(2, 6)
        freqs = [R.randint(1, 30) for _ in range(n)]
        data = b"".join(bytes([i]) * f for i, f in enumerate(freqs))
        L = lens(data)
        assert sum(freqs[s] * l for s, l in L.items()) == brute_force_best_cost(freqs), freqs


def test_cost_is_within_one_bit_of_entropy():
    for _ in range(50):
        data = bytes(R.choices(range(30), weights=[R.random() ** 3 + 0.001 for _ in range(30)], k=3000))
        h, avg = entropy_bits_per_symbol(data), average_code_length(data)
        assert h - 1e-9 <= avg < h + 1


def test_worst_case_skewed_frequencies_produce_a_deep_tree_and_still_roundtrip():
    fib = [1, 1]
    while len(fib) < 18: fib.append(fib[-1] + fib[-2])
    data = b"".join(bytes([i]) * f for i, f in enumerate(fib))
    assert max(lens(data).values()) == len(fib) - 1
    assert decompress(compress(data)) == data


# ---------- compression behaviour (data-dependent, as the brief says) ----------
def test_skewed_text_shrinks_a_lot_and_random_bytes_do_not():
    skewed = bytes(R.choices(b"etaoin shrdlu", weights=[12, 9, 8, 7, 7, 7, 6, 6, 6, 4, 4, 3, 3], k=50_000))
    assert len(compress(skewed)) < 0.55 * len(skewed)
    rnd = os.urandom(50_000)
    assert len(compress(rnd)) > 0.99 * len(rnd)                      # uniform bytes have nothing to exploit
    assert len(compress(zlib.compress(skewed * 5, 9))) > 0.98 * len(zlib.compress(skewed * 5, 9))     # already-compressed data too


def test_tiny_inputs_can_grow_because_of_the_header():
    assert len(compress(b"hi")) > 2


# ---------- hostile / corrupt input ----------
def hdr(n, pairs, payload=b""):
    return struct.pack(">4sQH", MAGIC, n, len(pairs)) + b"".join(bytes(p) for p in pairs) + payload


@pytest.mark.parametrize("blob", [
    b"", b"HUF", b"XXXX" + bytes(20),                                   # too short / bad magic
    hdr(5, [(97, 1)], b"\x00")[:-1],                                    # truncated payload
    hdr(10, [(97, 1), (98, 1)], b"\x00"),                               # claims 10 symbols but only 8 bits exist
    hdr(1 << 40, [(97, 1), (98, 1)], b"\x00"),                          # absurd claimed length
    hdr(3, [(97, 1), (97, 1)], b"\x00"),                                # duplicate symbol
    hdr(3, [(97, 0), (98, 1)], b"\x00"),                                # zero-length code
    hdr(3, [(97, 1), (98, 1), (99, 1)], b"\x00"),                       # violates Kraft (3 codes of length 1)
    hdr(3, [(97, 2), (98, 2)], b"\x00"),                                # incomplete code (Kraft sum 0.5)
    hdr(0, [(97, 1)]), hdr(5, []),                                      # inconsistent header
])
def test_corrupt_files_raise_huffman_error_not_crashes_or_hangs(blob):
    with pytest.raises(HuffmanError):
        decompress(blob)


def test_trailing_garbage_and_dirty_padding_are_rejected():
    good = compress(b"aaab")                                            # two 1-bit codes: 4 data bits + 4 padding bits
    assert decompress(good) == b"aaab"
    with pytest.raises(HuffmanError, match="after the end"):
        decompress(good + b"\x00")
    dirty = bytearray(good); dirty[-1] |= 0x01                          # a stray 1 inside the padding
    with pytest.raises(HuffmanError, match="padding"):
        decompress(bytes(dirty))


def test_random_bit_flips_never_crash_the_decoder():
    blob = bytearray(compress(b"the rain in spain stays mainly in the plain" * 10))
    for _ in range(300):
        mutated = bytearray(blob)
        mutated[R.randrange(len(mutated))] ^= 1 << R.randrange(8)
        try:
            decompress(bytes(mutated))
        except HuffmanError:
            pass                                                          # any other exception type would fail the test
