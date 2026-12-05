import random
import string

import pytest

from repeatfinder import main
from suffix import (lcp_array, longest_common_substring, longest_repeated_substring, suffix_array,
                    suffix_array_naive)


def naive_lcp(s, sa):
    def common(a, b):
        n = 0
        while a + n < len(s) and b + n < len(s) and s[a + n] == s[b + n]:
            n += 1
        return n
    return ([0] + [common(sa[j - 1], sa[j]) for j in range(1, len(sa))])[: len(sa)]


def test_banana():
    s = "banana"
    sa = suffix_array(s)
    assert sa == [5, 3, 1, 0, 4, 2]
    assert lcp_array(s, sa) == [0, 1, 3, 0, 0, 2]


@pytest.mark.parametrize("s", ["", "a", "aa", "aaaa", "abab", "mississippi", "abcabcabc"])
def test_edge_cases_match_naive(s):
    assert suffix_array(s) == suffix_array_naive(s)
    assert lcp_array(s, suffix_array(s)) == naive_lcp(s, suffix_array_naive(s))


@pytest.mark.parametrize("seed", range(60))
def test_random_matches_oracle(seed):
    rng = random.Random(seed)
    s = "".join(rng.choices("abc" if seed % 2 else string.ascii_lowercase, k=rng.randint(1, 80)))
    sa = suffix_array(s)
    assert sa == suffix_array_naive(s)
    assert lcp_array(s, sa) == naive_lcp(s, sa)


def test_longest_repeated_substring():
    assert longest_repeated_substring("banana") == ("ana", [1, 3])  # overlapping occurrences allowed
    assert longest_repeated_substring("abcdef") == ("", [])
    assert longest_repeated_substring("") == ("", [])
    sub, pos = longest_repeated_substring("xabcyabczabc")
    assert sub == "abc" and pos == [1, 5, 9]


@pytest.mark.parametrize("seed", range(30))
def test_lrs_length_matches_brute_force(seed):
    rng = random.Random(seed)
    s = "".join(rng.choices("ab", k=rng.randint(2, 40)))
    best = max((L for L in range(len(s) - 1, 0, -1) if any(s.count(s[i:i + L]) > 1 or
               s.find(s[i:i + L], i + 1) != -1 for i in range(len(s) - L + 1))), default=0)
    sub, pos = longest_repeated_substring(s)
    assert len(sub) == best
    assert all(s.startswith(sub, p) for p in pos)


def test_longest_common_substring():
    assert longest_common_substring("xabcdy", "zabcdw") == "abcd"
    assert longest_common_substring("abc", "xyz") == ""
    with pytest.raises(ValueError):
        longest_common_substring("a\x00", "b")


def test_cli(tmp_path, capsys):
    f = tmp_path / "t.txt"
    f.write_text("banana\n")
    main([str(f)])
    out = capsys.readouterr().out
    assert "'ana'" in out and "1, 3" in out
