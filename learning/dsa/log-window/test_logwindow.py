import random
from collections import Counter

import pytest

from cli import main
from logwindow import min_window, min_window_brute, min_window_string, search_lines


@pytest.mark.parametrize("s,t,want", [
    ("ADOBECODEBANC", "ABC", "BANC"),
    ("a", "a", "a"),
    ("a", "aa", ""),
    ("aa", "aa", "aa"),
    ("abc", "", ""),
    ("ab", "b", "b"),
    ("bba", "ab", "ba"),
])
def test_classic_string_cases(s, t, want):
    assert min_window_string(s, t) == want


def test_repeated_requirement_counts():
    assert min_window_string("aabdec", "aab") == "aab"


def test_sliding_matches_brute_force_on_random_strings():
    rng = random.Random(4)
    for _ in range(1500):
        s = "".join(rng.choice("abcd") for _ in range(rng.randint(0, 25)))
        t = "".join(rng.choice("abcd") for _ in range(rng.randint(1, 5)))
        items = [Counter(c) for c in s]
        assert min_window(items, Counter(t)) == min_window_brute(items, Counter(t)), (s, t)


def test_min_types_matches_brute_force():
    rng = random.Random(8)
    for _ in range(800):
        s = "".join(rng.choice("abcde") for _ in range(rng.randint(0, 20)))
        need = Counter(rng.sample("abcde", rng.randint(1, 4)))
        k = rng.randint(1, len(need))
        items = [Counter(c) for c in s]
        assert min_window(items, need, k) == min_window_brute(items, need, k), (s, dict(need), k)


def test_have_is_not_overcounted_by_surplus_occurrences():
    # 'a' appears many times before 'b'; must not be treated as if b were satisfied
    assert min_window_string("aaaaab", "ab") == "ab"
    assert min_window_string("aaaaa", "ab") == ""


def test_invalid_need():
    with pytest.raises(ValueError):
        min_window([Counter("a")], Counter())
    with pytest.raises(ValueError):
        min_window([Counter("a")], Counter({"a": 0}))
    with pytest.raises(ValueError):
        min_window([Counter("a")], Counter("a"), min_types=2)


LOG = [
    "10:00 INFO boot",
    "10:01 ERROR db-7 connection refused",     # 2
    "10:01 INFO healthy",
    "10:02 INFO healthy",
    "10:03 WARN timeout talking to cache",     # 4
    "10:04 INFO healthy",
    "10:05 ERROR timeout on db-7",             # 6 : has all three
    "10:06 ERROR db-7 retry",
]


def test_log_search_finds_smallest_block_across_lines():
    assert search_lines(LOG, ["error", "timeout", "db-7"]) == (6, 7)   # the single line (log line 7) wins


def test_log_search_spans_lines_when_no_single_line_has_all():
    # WARN is on index 4; nearest db-7 after it is index 6 (before it: index 1, 4 lines away)
    assert search_lines(LOG, ["WARN", "db-7"]) == (4, 7)
    assert search_lines(LOG[:5], ["error", "timeout"]) == (1, 5)


def test_log_search_is_case_insensitive_dedupes_and_rejects_empty():
    assert search_lines(LOG, ["ERROR", "error", "Error"]) == (1, 2)
    with pytest.raises(ValueError):
        search_lines(LOG, ["", ""])


def test_log_search_no_match_and_any_k():
    assert search_lines(LOG, ["error", "nonexistent"]) is None
    assert search_lines(LOG, ["error", "nonexistent"], min_types=1) == (1, 2)


def test_cli(tmp_path, capsys):
    f = tmp_path / "a.log"
    f.write_text("\n".join(LOG), encoding="utf-8")
    assert main([str(f), "error", "timeout", "db-7"]) == 0
    out = capsys.readouterr().out
    assert "lines 7-7" in out and "timeout on db-7" in out
    assert main([str(f), "zzz"]) == 1
    assert main([str(tmp_path / "missing.log"), "x"]) == 2
