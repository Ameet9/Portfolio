import itertools
import random

import pytest

from alien import InvalidOrder, alien_order, build_graph, is_sorted_under


def test_classic_example():
    assert alien_order(["wrt", "wrf", "er", "ett", "rftt"]) == "wertf"


def test_result_actually_sorts_the_input():
    words = ["wrt", "wrf", "er", "ett", "rftt"]
    assert is_sorted_under(words, alien_order(words))


def test_cycle_raises():
    with pytest.raises(InvalidOrder, match="cycle"):
        alien_order(["z", "x", "z"])
    with pytest.raises(InvalidOrder, match="cycle"):
        alien_order(["ab", "ba", "ab"])


def test_prefix_after_longer_word_raises_and_is_not_reported_as_a_cycle():
    with pytest.raises(InvalidOrder, match="prefix"):
        alien_order(["abc", "ab"])


def test_prefix_before_longer_word_is_fine():
    assert is_sorted_under(["ab", "abc"], alien_order(["ab", "abc"]))


def test_identical_adjacent_words_are_fine():
    assert is_sorted_under(["aa", "aa", "ab"], alien_order(["aa", "aa", "ab"]))


def test_isolated_letters_still_appear():
    out = alien_order(["a", "b", "zzz"])
    assert set(out) == {"a", "b", "z"}
    assert out.index("a") < out.index("b") < out.index("z")


def test_letters_in_unconstrained_tails_are_included():
    out = alien_order(["ax", "bz"])  # only a<b is known
    assert set(out) == set("abxz") and out.index("a") < out.index("b")


def test_empty_inputs():
    assert alien_order([]) == ""
    assert alien_order([""]) == ""
    assert sorted(alien_order(["abc"])) == ["a", "b", "c"]


def test_only_adjacent_pairs_and_first_difference_matter():
    adj, indeg = build_graph(["abc", "abd", "bcd"])
    assert adj["c"] == {"d"} and adj["a"] == {"b"}
    assert sum(indeg.values()) == 2  # nothing derived from the tails after the first difference


def test_a_constraint_derived_twice_counts_once():
    _, indeg = build_graph(["ba", "bb", "ca", "cb"])  # a<b appears twice (and b<c once)
    assert indeg["b"] == 1


def test_deterministic_tie_breaking_is_alphabetical():
    assert alien_order(["b", "a"]) == "ba"
    assert alien_order(["x", "y", "a"]) == "xya"
    assert alien_order(["ab", "ad"]) == "abd"


@pytest.mark.parametrize("seed", range(120))
def test_random_hidden_alphabets_roundtrip(seed):
    rng = random.Random(seed)
    alphabet = list("abcdef"[: rng.randint(2, 6)])
    rng.shuffle(alphabet)
    rank = {c: i for i, c in enumerate(alphabet)}
    words = ["".join(rng.choice(alphabet) for _ in range(rng.randint(1, 4))) for _ in range(rng.randint(1, 8))]
    words.sort(key=lambda w: [rank[c] for c in w])  # sorted under a hidden alphabet, so an answer must exist
    got = alien_order(words)
    assert set(got) == {c for w in words for c in w}
    assert is_sorted_under(words, got)


@pytest.mark.parametrize("seed", range(60))
def test_random_lists_agree_with_exhaustive_search(seed):
    rng = random.Random(seed + 1000)
    words = ["".join(rng.choice("abc") for _ in range(rng.randint(1, 3))) for _ in range(rng.randint(2, 5))]
    letters = sorted({c for w in words for c in w})
    exists = any(is_sorted_under(words, "".join(p)) for p in itertools.permutations(letters))
    if exists:
        assert is_sorted_under(words, alien_order(words))
    else:
        with pytest.raises(InvalidOrder):
            alien_order(words)


def test_two_letters_freed_by_the_same_letter_come_out_alphabetically():
    words = ["aa", "ba", "bc"]  # a<b and a<c, nothing between b and c
    adj, _ = build_graph(words)
    assert adj["a"] == {"b", "c"}
    assert alien_order(words) == "abc"
