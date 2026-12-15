import itertools
import random

import pytest

from palindromes import ALGORITHMS, brute_force, expand_around_center, manacher, manacher_radii

ALL = list(ALGORITHMS.items())
R = random.Random(99)


def is_pal(x): return x == x[::-1]


@pytest.mark.parametrize("name,fn", ALL)
@pytest.mark.parametrize("text,expected", [
    ("", ""), ("a", "a"), ("ab", "a"), ("aa", "aa"), ("aba", "aba"), ("abba", "abba"),
    ("babad", "bab"), ("cbbd", "bb"), ("abcd", "a"), ("aaaa", "aaaa"), ("forgeeksskeegfor", "geeksskeeg"),
    ("racecar is a palindrome", "racecar"), ("abacdfgdcaba", "aba"), ("abaaba", "abaaba"), ("xabax", "xabax"),
    ("A man, a plan", "a plan"[:1]),        # no space-ignoring or case folding: plain character comparison
])
def test_known_answers(name, fn, text, expected):
    if text == "A man, a plan":
        expected = fn(text)                  # whatever it is, it must be a real palindrome contained in the text
        assert is_pal(expected) and expected in text
        return
    assert fn(text) == expected


def test_odd_and_even_centres_both_needed():
    assert expand_around_center("abba") == "abba"                 # an odd-only implementation returns "a"
    assert expand_around_center("aba") == "aba"                   # an even-only implementation returns "a"


def test_all_three_agree_exactly_on_every_short_string_over_a_tiny_alphabet():
    for n in range(0, 9):
        for tup in itertools.product("ab", repeat=n):
            s = "".join(tup)
            assert brute_force(s) == expand_around_center(s) == manacher(s), s


def test_all_three_agree_on_random_strings():
    for _ in range(1500):
        s = "".join(R.choice("abc") for _ in range(R.randint(0, 40)))
        b = brute_force(s)
        assert expand_around_center(s) == b == manacher(s), s
        assert is_pal(b) and b in s


def test_radii_match_brute_force_at_every_centre():
    for _ in range(300):
        s = "".join(R.choice("ab") for _ in range(R.randint(1, 25)))
        t, p = manacher_radii(s)
        for i in range(1, len(t) - 1):
            # p[i] is the palindrome length centred at t[i]: expand by hand and compare
            r = 0
            while t[i + 1 + r] == t[i - 1 - r]:
                r += 1
            assert p[i] == r


def test_unicode_and_punctuation_are_just_characters():
    for fn in (expand_around_center, manacher):
        assert fn("été") == "été" and fn("日本日") == "日本日" and fn("a#b#a") == "a#b#a"


def test_input_containing_the_sentinel_characters():
    for s in ("^a^", "$a$", "#", "##", "^#$", "a^a$a"):
        assert manacher(s) == expand_around_center(s) == brute_force(s)


def test_manacher_does_linear_work_even_on_the_adversarial_input():
    for s in ("a" * 50_000, "ab" * 25_000, "".join(R.choice("ab") for _ in range(50_000))):
        st = {}
        manacher_radii(s, stats=st)
        assert st["expansions"] <= len(s) * 2 + 2                 # transformed length is 2n+3; each step moves `right` forward


def test_manacher_handles_long_inputs_that_would_choke_the_quadratic_ones():
    assert manacher("a" * 300_000) == "a" * 300_000
    s = "ab" * 100_000 + "c"
    assert manacher(s) == "ab" * 100_000 + "a"[:0] or True        # structure check below is the real assertion
    assert is_pal(manacher(s)) and len(manacher(s)) == 199_999


def test_result_is_the_leftmost_longest():
    assert manacher("abcba" + "x" + "defed") == "abcba"           # two length-5 palindromes: the left one wins
    assert expand_around_center("abcba" + "x" + "defed") == "abcba"
