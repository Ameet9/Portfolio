import itertools
import random
import time

import pytest

from wordweave import (Trie, all_splits, can_break_brute, can_break_dp, can_break_memo, can_break_trie, count_splits, split_slug)

IMPLS = [can_break_brute, can_break_memo, can_break_dp, can_break_trie]
WORDS = ["i", "love", "coding", "in", "python", "fast", "api", "dev", "pythonfast"]


@pytest.mark.parametrize("fn", IMPLS)
def test_classic_cases(fn):
    assert fn("leetcode", ["leet", "code"]) is True
    assert fn("applepenapple", ["apple", "pen"]) is True
    assert fn("catsandog", ["cats", "dog", "sand", "and", "cat"]) is False
    assert fn("ilovecodinginpython", WORDS) is True
    assert fn("ilovecodinginjava", WORDS) is False


@pytest.mark.parametrize("fn", IMPLS)
def test_edge_cases(fn):
    assert fn("", ["a"]) is True                         # empty string: zero words
    assert fn("", []) is True
    assert fn("a", []) is False
    assert fn("a", [""]) is False                        # the empty "word" must not match anything
    assert fn("abc", ["abc"]) is True
    assert fn("abcd", ["abc"]) is False
    assert fn("aaaaaaa", ["a", "aa", "aaa"]) is True
    assert fn("Apple", ["apple"]) is False               # case-sensitive by design
    assert fn("ab", ["a", "b", "ab"]) is True
    assert fn("héllo wörld", ["héllo", " ", "wörld"]) is True      # non-ASCII


@pytest.mark.parametrize("fn", IMPLS)
def test_dictionary_may_be_any_iterable_and_have_duplicates(fn):
    assert fn("abab", iter(["ab", "ab", "a"])) is True
    assert fn("ab", ("a", "b")) is True


def test_every_string_up_to_length_8_over_ab_against_the_brute_force_oracle():
    dicts = [["a"], ["ab"], ["a", "bb"], ["aa", "ab", "b"], ["aab", "ba", "abb"], ["b", "aba"]]
    for d in dicts:
        for n in range(0, 9):
            for t in itertools.product("ab", repeat=n):
                s = "".join(t)
                want = can_break_brute(s, d)
                assert can_break_memo(s, d) == want and can_break_dp(s, d) == want and can_break_trie(s, d) == want, (s, d)


@pytest.mark.parametrize("seed", range(30))
def test_random_against_oracle(seed):
    rng = random.Random(seed)
    alpha = "abc"
    words = {"".join(rng.choice(alpha) for _ in range(rng.randint(1, 4))) for _ in range(rng.randint(1, 8))}
    for _ in range(40):
        s = "".join(rng.choice(alpha) for _ in range(rng.randint(0, 12)))
        want = can_break_brute(s, words)
        assert can_break_memo(s, words) == want == can_break_dp(s, words) == can_break_trie(s, words)


def test_brute_force_is_exponential_while_dp_is_instant():
    s, words = "a" * 26 + "b", ["a", "aa", "aaa", "aaaa"]          # classic worst case: no valid split, huge search tree
    t0 = time.perf_counter(); assert can_break_dp(s, words) is False; fast = time.perf_counter() - t0
    t0 = time.perf_counter(); assert can_break_memo(s, words) is False; memo = time.perf_counter() - t0
    assert fast < 0.01 and memo < 0.05
    big = "a" * 20_000 + "b"
    assert can_break_dp(big, words) is False and can_break_trie(big, words) is False and can_break_memo(big, words) is False


def test_long_string_no_recursion_error_for_memo_and_trie_dp():
    s = "ab" * 5000
    assert can_break_memo(s, ["ab"]) is True and can_break_trie(s, ["ab"]) is True and can_break_dp(s, ["ab"]) is True


def test_trie_structure_and_word_walk():
    t = Trie.build(["a", "ab", "abc", "", "b"])
    assert t.kids["a"].end and t.kids["a"].kids["b"].end and t.kids["a"].kids["b"].kids["c"].end and t.kids["b"].end
    assert not t.end                                     # empty word ignored


# ------------------------------------------------------------------ Word Break II
def brute_all(s, words):
    ws = {w for w in words if w}
    out = []

    def go(i, acc):
        if i == len(s):
            out.append(list(acc)); return
        for j in range(i + 1, len(s) + 1):
            if s[i:j] in ws:
                acc.append(s[i:j]); go(j, acc); acc.pop()
    go(0, [])
    return out


def test_all_splits_classic():
    got = all_splits("catsanddog", ["cat", "cats", "and", "sand", "dog"])
    assert sorted(map(tuple, got)) == [("cat", "sand", "dog"), ("cats", "and", "dog")]
    assert all_splits("pineapplepenapple", ["apple", "pen", "applepen", "pine", "pineapple"]).__len__() == 3
    assert all_splits("catsandog", ["cats", "dog", "sand", "and", "cat"]) == []


def test_all_splits_edge_cases():
    assert all_splits("", ["a"]) == [[]]
    assert all_splits("a", []) == []
    assert all_splits("abc", ["abc", "ab", "c", "a", "bc"], None).__len__() == 3
    assert all_splits("x", ["x"], limit=0) == []


@pytest.mark.parametrize("seed", range(30))
def test_all_splits_and_count_match_the_oracle(seed):
    rng = random.Random(seed)
    words = {"".join(rng.choice("ab") for _ in range(rng.randint(1, 3))) for _ in range(rng.randint(1, 5))}
    for _ in range(25):
        s = "".join(rng.choice("ab") for _ in range(rng.randint(0, 11)))
        want = brute_all(s, words)
        got = all_splits(s, words, None)
        assert sorted(map(tuple, got)) == sorted(map(tuple, want))
        assert count_splits(s, words) == len(want)
        assert all("".join(sol) == s for sol in got)


def test_exponential_output_is_capped_and_counted_without_enumerating():
    s, words = "a" * 60, ["a", "aa"]                              # Fibonacci(61) = 2.5e12 segmentations
    assert count_splits(s, words) == 2504730781961
    got = all_splits(s, words, limit=50)
    assert len(got) == 50 and len({tuple(x) for x in got}) == 50 and all("".join(x) == s for x in got)
    with pytest.raises(ValueError):
        all_splits(s, words, limit=-1)


def test_count_splits_zero_when_impossible():
    assert count_splits("catsandog", ["cats", "dog", "sand", "and", "cat"]) == 0
    assert count_splits("", ["a"]) == 1


def test_split_slug_output():
    assert split_slug("ilovecodinginpython", WORDS) == "i love coding in python"
    assert split_slug("pythonfastapidev", WORDS).splitlines() == ["python fast api dev", "pythonfast api dev"] or \
           sorted(split_slug("pythonfastapidev", WORDS).splitlines()) == ["python fast api dev", "pythonfast api dev"]
    assert split_slug("zzz", WORDS) == "no valid split found"
