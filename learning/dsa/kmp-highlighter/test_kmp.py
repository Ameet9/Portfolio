import random

from kmp import build_lps, highlight, kmp_search, naive_search, search_lines


def test_lps_known_example():
    assert build_lps("ababaca") == [0, 0, 1, 2, 3, 0, 1]
    assert build_lps("aaaa") == [0, 1, 2, 3]
    assert build_lps("abc") == [0, 0, 0]


def test_search_basic():
    assert kmp_search("aabcabcabc", "abc") == [1, 4, 7]
    assert kmp_search("hello", "xyz") == []


def test_overlapping_matches():
    assert kmp_search("aaaa", "aa") == [0, 1, 2]


def test_edge_cases():
    assert kmp_search("abc", "") == []
    assert kmp_search("ab", "abc") == []
    assert kmp_search("", "a") == []
    assert kmp_search("abc", "abc") == [0]


def test_matches_naive_on_random_strings():
    rng = random.Random(0)
    for _ in range(500):
        text = "".join(rng.choice("ab") for _ in range(rng.randint(0, 30)))
        pat = "".join(rng.choice("ab") for _ in range(rng.randint(1, 5)))
        assert kmp_search(text, pat) == naive_search(text, pat)


def test_worst_case_for_naive_is_fine_for_kmp():
    assert kmp_search("a" * 5000 + "b", "a" * 500 + "b") == [4500]


def test_highlight_merges_overlaps():
    assert highlight("aaaa", [0, 1, 2], 2) == "[aaaa]"
    assert highlight("xabyab", [1, 4], 2) == "x[ab]y[ab]"


def test_case_insensitive_search_lines():
    hits = list(search_lines(["Hello hello", "nope"], "HELLO", ignore_case=True))
    assert len(hits) == 1 and hits[0][0] == 1 and hits[0][1] == [0, 6]
    assert list(search_lines(["Hello"], "HELLO")) == []


def test_unicode():
    assert kmp_search("héllo wörld héllo", "héllo") == [0, 12]
