import random

import pytest

from wordguard import Match, WordGuard, main, naive_find_all


def spans(ms):
    return [(m.start, m.end, m.pattern) for m in ms]


def test_classic_overlapping_suffix_patterns_she_he_hers_his():
    g = WordGuard(["he", "she", "his", "hers"])
    got = spans(g.find_all("ushers"))
    assert got == [(1, 4, "she"), (2, 4, "he"), (2, 6, "hers")]          # 'he' is reported although it is a suffix of 'she'


def test_overlapping_occurrences_of_the_same_pattern():
    assert spans(WordGuard(["aa"]).find_all("aaaa")) == [(0, 2, "aa"), (1, 3, "aa"), (2, 4, "aa")]


def test_pattern_that_is_a_prefix_and_a_suffix_of_another():
    g = WordGuard(["a", "ab", "bab", "bc", "bca", "c", "caa"])
    assert spans(g.find_all("abccab")) == sorted(spans(naive_find_all("abccab", ["a", "ab", "bab", "bc", "bca", "c", "caa"])))


def test_no_matches_and_empty_text():
    g = WordGuard(["abc"])
    assert g.find_all("") == [] and g.find_all("xyz") == []
    assert WordGuard([]).find_all("anything") == []


def test_duplicate_patterns_are_reported_once():
    assert len(WordGuard(["x", "x"]).find_all("x")) == 1


@pytest.mark.parametrize("seed", range(120))
def test_matches_naive_oracle_on_random_inputs(seed):
    rng = random.Random(seed)
    alphabet = "ab" if seed % 2 else "abc"
    pats = list({"".join(rng.choice(alphabet) for _ in range(rng.randint(1, 5))) for _ in range(rng.randint(1, 12))})
    text = "".join(rng.choice(alphabet) for _ in range(rng.randint(0, 60)))
    assert WordGuard(pats, case_insensitive=False).find_all(text) == naive_find_all(text, pats, case_insensitive=False)


def test_case_insensitive_default_and_case_sensitive_option():
    assert spans(WordGuard(["BaD"]).find_all("a bAd day")) == [(2, 5, "BaD")]
    assert WordGuard(["BaD"], case_insensitive=False).find_all("a bAd day") == []


def test_unicode_casefold_changes_length_but_offsets_stay_correct():
    text = "Straße and STRASSE"                       # 'ß' casefolds to 'ss'
    ms = WordGuard(["strasse"]).find_all(text)
    assert [text[m.start:m.end] for m in ms] == ["Straße", "STRASSE"]
    assert WordGuard(["ss"]).find_all("Maß") [0] == Match(2, 3, "ss")      # the whole 'ß' character is the match


def test_non_ascii_patterns():
    assert spans(WordGuard(["çaça", "日本"]).find_all("xx ÇAÇA 日本語")) == [(3, 7, "çaça"), (8, 10, "日本")]


def test_whole_word_mode_avoids_the_scunthorpe_problem():
    g = WordGuard(["ass"])
    text = "class assistant ass, (ass) pass"
    assert len(g.find_all(text)) == 5
    assert [m.start for m in g.find_all(text, whole_words=True)] == [16, 22]
    assert g.find_all("ass", whole_words=True) and g.find_all("_ass", whole_words=True) == []


def test_censor_masks_overlaps_once_and_keeps_length():
    g = WordGuard(["she", "hers"])
    assert g.censor("ushers!") == "u*****!"
    assert len(g.censor("ushers!")) == len("ushers!")
    assert g.censor("a bad word", mask="#") == "a bad word"
    with pytest.raises(ValueError): g.censor("x", mask="ab")


@pytest.mark.parametrize("bad", [[""], [None], [123], ["x" * 1001]])
def test_pattern_validation(bad):
    with pytest.raises(ValueError):
        WordGuard(bad)


def test_deep_pattern_chain_does_not_recurse():
    p = "a" * 900
    g = WordGuard([p, "a"])
    assert len(g.find_all("a" * 1000)) == 1000 + (1000 - 900 + 1)


def test_cli(capsys, tmp_path):
    f = tmp_path / "w.txt"; f.write_text("darn\nheck\n")
    assert main(["--words", "@" + str(f), "--text", "oh HECK no"]) == 1
    assert "3-7\theck\t'HECK'" in capsys.readouterr().out
    assert main(["--words", "darn", "--text", "clean"]) == 0
    assert main(["--words", "darn", "--text", "a darn b", "--censor"]) == 0 and "a **** b" in capsys.readouterr().out
