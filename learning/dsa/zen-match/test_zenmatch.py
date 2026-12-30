import random

import pytest

from zenmatch import (AhoCorasick, concat_patterns_zrun, find_all, naive_find_all,
                      search_many, z_function)


def z_brute(s):
    out = []
    for i in range(len(s)):
        k = 0
        while i + k < len(s) and s[k] == s[i + k]:
            k += 1
        out.append(k)
    return out


def test_known_z_arrays():
    assert z_function("aaaa") == [4, 3, 2, 1]
    assert z_function("aabxaab") == [7, 1, 0, 0, 3, 1, 0]
    assert z_function("abc") == [3, 0, 0]
    assert z_function("a") == [1]
    assert z_function("") == []


def test_z_matches_brute_force_on_random_strings():
    rng = random.Random(0)
    for _ in range(2000):
        s = "".join(rng.choice("ab" if rng.random() < .6 else "abc") for _ in range(rng.randint(0, 30)))
        assert z_function(s) == z_brute(s), s


def test_find_all_overlapping_and_edges():
    assert find_all("aa", "aaaa") == [0, 1, 2]
    assert find_all("abc", "abc") == [0]
    assert find_all("abc", "ab") == []
    assert find_all("x", "") == []
    assert find_all("ab", "ababab") == [0, 2, 4]


def test_find_all_matches_str_find_on_random_inputs():
    rng = random.Random(1)
    for _ in range(1500):
        text = "".join(rng.choice("ab") for _ in range(rng.randint(0, 40)))
        pat = "".join(rng.choice("ab") for _ in range(rng.randint(1, 5)))
        assert find_all(pat, text) == naive_find_all(pat, text)


def test_separator_stops_matches_spilling_across_the_boundary():
    # With a plain concatenation "aa"+"aa" the Z-value at the text start could be
    # inflated by running past the boundary. The sentinel prevents that.
    assert find_all("aa", "a") == []
    assert find_all("ab", "b") == []


def test_text_containing_hash_or_nul_still_works():
    assert find_all("a#b", "xa#by") == [1]
    assert find_all("a\x00", "a\x00a\x00") == [0, 2]


def test_empty_pattern_rejected():
    with pytest.raises(ValueError):
        find_all("", "abc")
    with pytest.raises(ValueError):
        naive_find_all("", "abc")
    with pytest.raises(ValueError):
        AhoCorasick(["a", ""])


def test_search_many_equals_naive():
    text = "ERROR disk full; WARN slow; ERROR timeout; INFO ok; ERRORERROR"
    pats = ["ERROR", "WARN", "timeout", "NOPE", "ERROR"]
    got = search_many(pats, text)
    assert got == {p: naive_find_all(p, text) for p in dict.fromkeys(pats)}


def test_aho_corasick_equals_naive_with_overlapping_and_nested_patterns():
    rng = random.Random(2)
    for _ in range(600):
        text = "".join(rng.choice("abc") for _ in range(rng.randint(0, 40)))
        pats = list({"".join(rng.choice("abc") for _ in range(rng.randint(1, 4))) for _ in range(rng.randint(1, 6))})
        got = AhoCorasick(pats).search(text)
        for p in pats:
            assert got[p] == naive_find_all(p, text), (pats, text, p)


def test_one_run_over_concatenated_patterns_misses_every_pattern_but_the_first():
    text = "ERROR then WARN then ERROR"
    got = concat_patterns_zrun(["ERROR", "WARN"], text)
    assert set(got) == {"ERROR"}                    # WARN is never searched
    assert got["ERROR"] == naive_find_all("ERROR", text)
    assert search_many(["ERROR", "WARN"], text)["WARN"] == [11]   # the per-pattern way finds it
