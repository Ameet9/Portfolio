import random

import pytest

import cli
from rolling import (BASE, PRIME, Stats, duplicate_kgrams, duplicate_lines, hash_str, naive_search, roll, search,
                     search_many, windows)


def test_roll_matches_recomputation_for_every_window():
    rng = random.Random(1)
    text = "".join(rng.choice("abcxyz é漢") for _ in range(300))
    for m in (1, 2, 7, 50):
        for i, h in windows(text, m):
            assert h == hash_str(text[i:i + m])


def test_hand_traced_example_abc_to_bcd():
    m = 3
    power = pow(BASE, m - 1, PRIME)
    h = hash_str("abc")
    assert h == (97 * 256 * 256 + 98 * 256 + 99) % PRIME
    assert roll(h, "a", "d", power) == hash_str("bcd")


@pytest.mark.parametrize("text,pat,want", [
    ("hello world", "o", [4, 7]),
    ("aaaa", "aa", [0, 1, 2]),                  # overlapping matches
    ("abc", "abcd", []),
    ("abc", "abc", [0]),
    ("", "a", []),
    ("héllo wörld wörld", "wörld", [6, 12]),
])
def test_search_known_cases(text, pat, want):
    assert search(text, pat) == want == naive_search(text, pat)


def test_search_matches_naive_on_random_inputs():
    rng = random.Random(2)
    for _ in range(1500):
        t = "".join(rng.choice("ab") for _ in range(rng.randint(0, 40)))
        p = "".join(rng.choice("ab") for _ in range(rng.randint(1, 6)))
        assert search(t, p) == naive_search(t, p)


def test_forced_collisions_never_cause_false_matches():
    rng = random.Random(3)
    stats = Stats()
    for _ in range(300):
        t = "".join(rng.choice("abcdef") for _ in range(60))
        p = "".join(rng.choice("abcdef") for _ in range(3))
        assert search(t, p, prime=7, stats=stats) == naive_search(t, p)    # tiny prime: collisions everywhere
    assert stats.collisions > 100                                         # and verification caught them


def test_empty_pattern_and_bad_window_rejected():
    with pytest.raises(ValueError):
        search("abc", "")
    with pytest.raises(ValueError):
        list(windows("abc", 0))


def test_search_many_single_pass_matches_individual_searches():
    text = "the quick brown fox jumps over the lazy dog the end"
    pats = ["the", "fox", "dog", "cat", "end"]
    got = search_many(text, pats)
    assert got == {p: naive_search(text, p) for p in pats}
    assert got["cat"] == []
    with pytest.raises(ValueError):
        search_many(text, ["ab", "abc"])


def test_duplicate_lines_groups_exact_repeats_only():
    lines = ["a", "b", "a", "c", "b", "a", "d"]
    assert duplicate_lines(lines) == [[0, 2, 5], [1, 4]]
    assert duplicate_lines(["x", "y"]) == []
    assert duplicate_lines([]) == []


def test_duplicate_lines_with_forced_collisions_stay_correct():
    lines = [f"line-{i % 5}" for i in range(50)] + [f"unique-{i}" for i in range(50)]
    stats = Stats()
    groups = duplicate_lines(lines, prime=11, stats=stats)
    assert len(groups) == 5 and all(len(g) == 10 for g in groups)
    assert stats.collisions > 0


def test_duplicate_kgrams():
    d = duplicate_kgrams("abcXabcYabc", 3)
    assert d == {"abc": [0, 4, 8]}
    assert duplicate_kgrams("abcdef", 3) == {}
    assert duplicate_kgrams("ab", 3) == {}
    d2 = duplicate_kgrams("aaaa", 2)
    assert d2 == {"aa": [0, 1, 2]}


def test_cli(tmp_path, capsys):
    f = tmp_path / "t.txt"
    f.write_text("alpha\nbeta\nalpha\n\n\nbeta\nalpha\n")
    assert cli.main(["lines", str(f)]) == 0
    out = capsys.readouterr().out
    assert "3x [1, 3, 7]" in out and "2 duplicated line groups" in out      # blank lines ignored
    assert cli.main(["search", str(f), "beta"]) == 0
    assert "2 match(es)" in capsys.readouterr().out
    assert cli.main(["search", str(tmp_path / "nope"), "x"]) == 2
