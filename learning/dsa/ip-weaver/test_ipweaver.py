import ipaddress
import itertools
import random

import pytest

from ipweaver import count_ips, is_valid_octet, main, restore_ips, restore_ips_traced


def oracle(s):
    """Independent: try every placement of 3 dots and let the standard library judge each candidate."""
    out = []
    for cuts in itertools.combinations(range(1, len(s)), 3):
        parts = [s[a:b] for a, b in zip((0, *cuts), (*cuts, len(s)))]
        cand = ".".join(parts)
        try:
            ipaddress.IPv4Address(cand)
        except ValueError:
            continue
        out.append(cand)
    return sorted(out)


def test_plans_examples():
    assert sorted(restore_ips("25525511135")) == ["255.255.11.135", "255.255.111.35"]
    assert restore_ips("0000") == ["0.0.0.0"]
    assert restore_ips("1") == []


def test_classic_leetcode_cases():
    assert sorted(restore_ips("101023")) == ["1.0.10.23", "1.0.102.3", "10.1.0.23", "10.10.2.3", "101.0.2.3"]
    assert restore_ips("010010") == ["0.10.0.10", "0.100.1.0"]
    assert restore_ips("1111") == ["1.1.1.1"]


@pytest.mark.parametrize("seg,ok", [("0", True), ("1", True), ("9", True), ("10", True), ("99", True), ("100", True), ("199", True), ("200", True), ("249", True), ("250", True), ("255", True),
                                    ("256", False), ("299", False), ("300", False), ("999", False), ("00", False), ("01", False), ("001", False), ("010", False), ("0000", False),
                                    ("", False), ("1000", False), ("-1", False), ("+1", False), ("1 ", False), (" 1", False), ("1.", False), ("a", False), ("²", False), ("٣", False), ("1e2", False)])
def test_octet_validation_table(seg, ok):
    assert is_valid_octet(seg) is ok


def test_length_boundaries():
    assert restore_ips("") == [] and restore_ips("111") == [] and restore_ips("1" * 13) == []
    assert restore_ips("1" * 4) == ["1.1.1.1"] and len(restore_ips("1" * 12)) == 1 and restore_ips("1" * 12) == ["111.111.111.111"]


def test_all_zero_strings():
    assert restore_ips("00000") == [] and restore_ips("0" * 12) == []


def test_non_digits_and_unicode_digits_rejected():
    for bad in ("1a1a1a1a", "1.1.1.1", "١٢٣٤", "12 34", "-1-1-1-1", "²²²²"):
        assert restore_ips(bad) == []


def test_non_string_input_rejected():
    with pytest.raises(TypeError):
        restore_ips(1111)


def test_results_are_valid_unique_and_reassemble_to_the_input():
    for s in ("25525511135", "101023", "1111", "255255255255", "0279245587303"):
        got = restore_ips(s)
        assert len(set(got)) == len(got)
        for ip in got:
            assert ip.replace(".", "") == s and len(ip.split(".")) == 4
            ipaddress.IPv4Address(ip)


def test_max_address():
    assert restore_ips("255255255255") == ["255.255.255.255"]


@pytest.mark.parametrize("seed", range(80))
def test_random_strings_match_the_stdlib_oracle(seed):
    r = random.Random(seed)
    alphabet = r.choice(["01", "0123456789", "0125", "25"])
    s = "".join(r.choice(alphabet) for _ in range(r.randint(0, 14)))
    assert sorted(restore_ips(s)) == oracle(s), s


def test_exhaustive_binary_alphabet_up_to_length_8():
    for n in range(0, 9):
        for t in itertools.product("01", repeat=n):
            s = "".join(t)
            assert sorted(restore_ips(s)) == oracle(s), s


def test_pruning_never_changes_the_answer_but_cuts_work():
    for s in ("25525511135", "1" * 20, "9" * 30, "0" * 7, "1"):
        a, ta = restore_ips_traced(s, prune=True); b, tb = restore_ips_traced(s, prune=False)
        assert sorted(a) == sorted(b)
        assert ta.explored <= tb.explored
    _, tp = restore_ips_traced("1" * 40, prune=True); _, tn = restore_ips_traced("1" * 40, prune=False)
    assert tp.explored == 1 and tp.pruned == 1                           # 40 digits can never fit 4 octets: rejected at the root
    assert tn.explored > tp.explored


def test_trace_counts_are_consistent():
    ips, tr = restore_ips_traced("25525511135")
    assert tr.solutions == len(ips) == 2 and tr.explored > tr.solutions and tr.pruned > 0


def test_search_work_is_bounded_regardless_of_input_length():
    # at most 3 choices at each of 4 levels -> <= 1 + 3 + 9 + 27 + 81 nodes, even for a 10_000-digit string
    _, tr = restore_ips_traced("1" * 10_000)
    assert tr.explored <= 121
    _, tr = restore_ips_traced("1" * 12)
    assert tr.explored <= 121


def test_count_matches_list_length():
    for s in ("25525511135", "0000", "1", "101023", "1" * 9):
        assert count_ips(s) == len(restore_ips(s))


def test_cli(capsys):
    assert main(["25525511135"]) == 0
    cap = capsys.readouterr()
    assert cap.out.split() == ["255.255.11.135", "255.255.111.35"] and "explored" in cap.err
    assert main([]) == 2 and main(["1", "2"]) == 2
    assert main(["1"]) == 0 and capsys.readouterr().out == ""


def test_exact_trace_for_hopeless_and_garbage_inputs():
    assert restore_ips_traced("111")[1].__dict__ == {"explored": 1, "pruned": 1, "solutions": 0}      # fewer digits than octets: cut at the root
    assert restore_ips_traced("x1111")[1].__dict__ == {"explored": 1, "pruned": 1, "solutions": 0}     # a non-digit can't start an octet: one cut, no deeper tries
