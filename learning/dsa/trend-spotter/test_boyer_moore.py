import random

import pytest

from boyer_moore import elements_over_n_k, find_candidates, frequency_map_baseline, majority_element
from trendspotter import main


def test_majority_found():
    assert majority_element([2, 2, 1, 1, 2, 2, 1, 2, 2]) == 2


def test_no_majority_reported_as_none():
    assert majority_element([1, 2, 3, 1, 2, 3]) is None


def test_first_pass_alone_returns_a_candidate_even_without_majority():
    data = [1, 2, 3]
    assert find_candidates(data, k=2) == {3: 1}  # a candidate, but 3 is no majority
    assert majority_element(data) is None  # pass 2 rejects it


def test_empty_and_single():
    assert majority_element([]) is None
    assert majority_element(["a"]) == "a"
    assert elements_over_n_k([]) == []


def test_exactly_half_is_not_majority():
    assert majority_element([1, 1, 2, 2]) is None


def test_n_over_3_two_winners():
    assert sorted(elements_over_n_k([1, 1, 1, 2, 2, 2, 3, 4])) == [1, 2]


def test_exactly_n_over_3_is_excluded():
    assert elements_over_n_k([1, 1, 2, 2, 3, 3]) == []


def test_at_most_k_minus_1_results():
    assert len(elements_over_n_k(list(range(100)) * 3, 3)) == 0


def test_invalid_k():
    with pytest.raises(ValueError):
        find_candidates([1], k=1)


def test_works_on_generator_stream():
    assert find_candidates((x for x in [5, 5, 5, 1, 2]), k=2) == {5: 1}


@pytest.mark.parametrize("seed", range(50))
def test_matches_hashmap_oracle(seed):
    rng = random.Random(seed)
    data = [rng.choice("aabbbcdefg") for _ in range(rng.randint(0, 60))]
    for k in (2, 3, 4):
        assert sorted(elements_over_n_k(data, k)) == sorted(frequency_map_baseline(data, k))


def test_cli_generate(capsys):
    assert main(["--generate", "5000"]) == 0
    out = capsys.readouterr().out
    assert "#python" in out and "#cloud" in out


def test_cli_file_half_mode(tmp_path, capsys):
    f = tmp_path / "m.txt"
    f.write_text("#a #a #a #b\nhello #A #c")
    main([str(f), "--mode", "half"])
    assert "trending: #a" in capsys.readouterr().out
