import itertools
import random
import time

import pytest

from palincore import (lps_brute, lps_length, lps_length_o_n, lps_memo, lps_string,
                       lps_table, make_palindrome_with_min_insertions, min_insertions_to_palindrome)


def oracle(s: str) -> int:
    """Try every subsequence (longest first) - independent of the recurrence."""
    n = len(s)
    for k in range(n, 0, -1):
        for idx in itertools.combinations(range(n), k):
            t = [s[i] for i in idx]
            if t == t[::-1]:
                return k
    return 0


def is_subsequence(t: str, s: str) -> bool:
    it = iter(s)
    return all(c in it for c in t)


KNOWN = [("", 0), ("a", 1), ("aa", 2), ("ab", 1), ("bbbab", 4), ("cbbd", 2), ("agbdba", 5), ("abcde", 1),
         ("racecar", 7), ("character", 5), ("aaaa", 4), ("abcba", 5)]


@pytest.mark.parametrize("s,expected", KNOWN)
def test_known_values_for_all_implementations(s, expected):
    assert lps_length(s) == expected
    assert lps_length_o_n(s) == expected
    if s:
        assert lps_brute(s)[0] == expected
        assert lps_memo(s)[0] == expected
    assert len(lps_string(s)) == expected


def test_it_is_a_subsequence_problem_not_a_substring_one():
    assert lps_length("abcxdcba") == 7   # 'abcdcba' with x skipped; the longest palindromic SUBSTRING is 1
    assert lps_string("abcxdcba") == "abcdcba"


def test_all_implementations_match_the_exhaustive_oracle():
    rng = random.Random(1)
    for _ in range(300):
        s = "".join(rng.choice("abc") for _ in range(rng.randint(0, 12)))
        want = oracle(s)
        assert lps_length(s) == want, s
        assert lps_length_o_n(s) == want, s
        if s:
            assert lps_brute(s)[0] == want and lps_memo(s)[0] == want, s


def test_reconstruction_is_a_real_palindromic_subsequence_of_the_right_length():
    rng = random.Random(2)
    for _ in range(400):
        s = "".join(rng.choice("abcd") for _ in range(rng.randint(0, 40)))
        t = lps_string(s)
        assert t == t[::-1]
        assert is_subsequence(t, s)
        assert len(t) == lps_length(s)


def test_reconstruction_with_unicode_and_single_alphabet():
    t = lps_string("\u00e9\u00e9x\u00e9")        # several answers of length 3 exist; any valid one is fine
    assert len(t) == 3 and t == t[::-1] and is_subsequence(t, "\u00e9\u00e9x\u00e9")
    assert lps_string("zzzz") == "zzzz"


def test_min_insertions_known_and_against_a_construction():
    assert min_insertions_to_palindrome("mbadm") == 2
    assert min_insertions_to_palindrome("leetcode") == 5
    assert min_insertions_to_palindrome("g") == 0
    assert min_insertions_to_palindrome("") == 0
    assert min_insertions_to_palindrome("aba") == 0


def test_the_constructed_palindrome_uses_exactly_the_minimum_insertions():
    rng = random.Random(3)
    for _ in range(400):
        s = "".join(rng.choice("abc") for _ in range(rng.randint(0, 25)))
        p = make_palindrome_with_min_insertions(s)
        assert p == p[::-1]
        assert is_subsequence(s, p)
        assert len(p) - len(s) == min_insertions_to_palindrome(s)


def test_min_insertions_is_truly_minimal_by_brute_force_over_short_strings():
    """No palindrome shorter than len(s)+answer contains s as a subsequence (alphabet {a,b})."""
    for n in range(1, 7):
        for s in map("".join, itertools.product("ab", repeat=n)):
            k = min_insertions_to_palindrome(s)
            for extra in range(k):
                total = n + extra
                for p in map("".join, itertools.product("ab", repeat=total)):
                    assert not (p == p[::-1] and is_subsequence(s, p)), (s, p)


def test_memoisation_collapses_the_exponential_blowup():
    s = "abcdefghijklmnopqrst"           # 20 distinct letters: worst case, no matches to shortcut
    _, brute_calls = lps_brute(s)
    _, memo_calls, states = lps_memo(s)
    assert states <= 20 * 21 // 2        # at most one state per (i, j) with i < j
    assert brute_calls > 100 * memo_calls
    print(f"n=20 distinct: brute calls {brute_calls:,}  memo calls {memo_calls}  distinct states {states}")


def test_table_entries_are_symmetric_substring_answers():
    s = "agbdba"
    dp = lps_table(s)
    for i in range(len(s)):
        for j in range(i, len(s)):
            assert dp[i][j] == oracle(s[i:j + 1])


def test_o_n_space_version_on_long_input_matches_table():
    rng = random.Random(4)
    s = "".join(rng.choice("abcde") for _ in range(300))
    assert lps_length_o_n(s) == lps_length(s)


def test_tabulation_handles_a_long_string_without_recursion_errors():
    s = "ab" * 500
    assert lps_length(s) == lps_length_o_n(s) >= 500
    assert len(lps_string(s)) == lps_length(s)


def test_benchmark_prints_growth():
    rows = []
    for n in (10, 15, 20, 24):
        s = "".join(chr(97 + i % 26) for i in range(n))
        t0 = time.perf_counter(); lps_brute(s); tb = time.perf_counter() - t0
        t0 = time.perf_counter(); lps_memo(s); tm = time.perf_counter() - t0
        t0 = time.perf_counter(); lps_length(s); tt = time.perf_counter() - t0
        rows.append((n, tb, tm, tt))
    for n, tb, tm, tt in rows:
        print(f"n={n:>2} brute {tb*1000:9.2f} ms  memo {tm*1000:7.3f} ms  table {tt*1000:7.3f} ms")
    assert rows[-1][1] > rows[0][1] * 50


def test_memo_on_the_empty_string():
    assert lps_memo("") == (0, 0, 0)
