import random
import subprocess
import sys

import pytest

from textscan import boyer_moore, last_occurrence, naive_search


def test_basic_matches():
    assert boyer_moore("abracadabra", "abra") == [0, 7]
    assert boyer_moore("abracadabra", "cad") == [4]
    assert boyer_moore("abracadabra", "xyz") == []


def test_overlapping_matches():
    assert boyer_moore("aaaaa", "aa") == [0, 1, 2, 3]
    assert boyer_moore("abababa", "aba") == [0, 2, 4]


def test_pattern_longer_than_text_and_equal_to_text():
    assert boyer_moore("ab", "abc") == []
    assert boyer_moore("abc", "abc") == [0]
    assert boyer_moore("", "a") == []


def test_empty_pattern_matches_everywhere_like_naive():
    assert boyer_moore("abc", "") == naive_search("abc", "") == [0, 1, 2, 3]


def test_single_character_pattern():
    assert boyer_moore("banana", "a") == [1, 3, 5]


def test_match_at_both_ends():
    assert boyer_moore("xabcx", "x") == [0, 4]
    assert boyer_moore("abcxx", "xx") == [3]


def test_last_occurrence_table():
    assert last_occurrence("abcab") == {"a": 3, "b": 4, "c": 2}


def test_character_absent_from_pattern_skips_the_whole_pattern():
    stats = {}
    assert boyer_moore("z" * 1000, "abcd", stats) == []
    assert stats["comparisons"] <= 1000 // 4 + 1  # one comparison per alignment, alignments jump by the pattern length


def test_shift_is_never_zero_or_negative_when_mismatch_char_is_to_the_right_of_j():
    # pattern "aba": mismatching text char 'b' at j=0 has last occurrence at 1 (> j) -> naive formula gives a negative shift
    assert boyer_moore("bbbbababa", "aba") == naive_search("bbbbababa", "aba")


def test_unicode():
    assert boyer_moore("héllo wörld wörld", "wörld") == [6, 12]
    assert boyer_moore("日本語日本", "日本") == [0, 3]


def test_sublinear_comparisons_on_distinct_pattern_and_degradation_on_repetitive():
    rng = random.Random(0)
    text = "".join(rng.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(100_000))
    s1 = {}
    boyer_moore(text, "qwertyuiop", s1)
    assert s1["comparisons"] < len(text) / 3  # skips most of the text
    s2 = {}
    boyer_moore("a" * 5000, "a" * 50, s2)
    assert s2["comparisons"] >= 5000  # every alignment matches: no skipping possible


def test_worst_case_is_quadratic_like_naive_for_the_bad_character_rule_alone():
    s = {}
    boyer_moore("a" * 400, "b" + "a" * 19, s)  # mismatch is found only at the leftmost pattern character, shift 1 each time
    assert s["comparisons"] > 300 * 15


@pytest.mark.parametrize("seed", range(200))
def test_agrees_with_naive_on_random_inputs(seed):
    rng = random.Random(seed)
    alpha = rng.choice(["ab", "abc", "abcdefgh"])
    text = "".join(rng.choice(alpha) for _ in range(rng.randint(0, 60)))
    pat = "".join(rng.choice(alpha) for _ in range(rng.randint(1, 6)))
    assert boyer_moore(text, pat) == naive_search(text, pat)


def test_cli_reports_positions_with_line_and_column(tmp_path):
    f = tmp_path / "t.txt"
    f.write_text("hello\nworld hello\n", encoding="utf-8")
    r = subprocess.run([sys.executable, "textscan.py", "hello", str(f)], capture_output=True, text=True)
    assert r.returncode == 0
    assert r.stdout.split("\n")[:2] == ["0\t1:1", "12\t2:7"]


def test_cli_errors(tmp_path):
    usage = subprocess.run([sys.executable, "textscan.py"], capture_output=True, text=True)
    assert usage.returncode == 2 and "usage" in usage.stderr
    empty = subprocess.run([sys.executable, "textscan.py", "", str(tmp_path)], capture_output=True, text=True)
    assert empty.returncode == 2
    missing = subprocess.run([sys.executable, "textscan.py", "a", str(tmp_path / "nope.txt")], capture_output=True, text=True)
    assert missing.returncode == 1 and "Traceback" not in missing.stderr


def test_cli_with_only_a_pattern_prints_usage_not_a_traceback():
    r = subprocess.run([sys.executable, "textscan.py", "abc"], capture_output=True, text=True)
    assert r.returncode == 2 and "usage" in r.stderr and "Traceback" not in r.stderr
