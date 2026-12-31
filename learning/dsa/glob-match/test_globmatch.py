import fnmatch
import random
import subprocess
import sys

import pytest

from globmatch import list_matches, match_memo, match_recursive, match_rolling, match_table

IMPLS = [match_recursive, match_memo, match_table, match_rolling]
CASES = [
    ("aa", "a", False), ("aa", "*", True), ("cb", "?a", False), ("adceb", "*a*b", True), ("acdcb", "a*c?b", False),
    ("", "", True), ("", "*", True), ("", "***", True), ("", "?", False), ("a", "", False), ("abc", "abc", True),
    ("abc", "a?c", True), ("abc", "a??", True), ("abc", "??", False), ("abc", "*c", True), ("abc", "a*", True),
    ("abc", "*b*", True), ("abc", "*d", False), ("mississippi", "m*iss*pi", True), ("mississippi", "m*iss*pp", False),
    ("ab", "*?*?*", True), ("a", "*?*?*", False), ("config1.json", "config?.json", True),
    ("config12.json", "config?.json", False), ("x.py", "*.py", True), (".py", "*.py", True), ("a.pyc", "*.py", False),
]


@pytest.mark.parametrize("impl", IMPLS)
@pytest.mark.parametrize("s,p,exp", CASES)
def test_known_cases(impl, s, p, exp):
    assert impl(s, p) is exp


def test_backtracking_case():
    for impl in IMPLS:
        assert impl("aaaaaaaaab", "*a*a*a*b") is True
        assert impl("aaaaaaaaaa", "*a*a*a*b") is False


@pytest.mark.parametrize("seed", range(200))
def test_all_implementations_agree_with_fnmatch(seed):
    rng = random.Random(seed)
    s = "".join(rng.choice("ab") for _ in range(rng.randint(0, 8)))
    p = "".join(rng.choice("ab*?") for _ in range(rng.randint(0, 7)))
    expected = fnmatch.fnmatchcase(s, p)
    assert [f(s, p) for f in IMPLS] == [expected] * 4


def test_regex_special_chars_are_literal():
    for impl in IMPLS:
        assert impl("a.b", "a.b") is True
        assert impl("axb", "a.b") is False
        assert impl("a+b", "a+b") is True
        assert impl("[x]", "[x]") is True


def test_polynomial_versions_survive_pathological_input():
    s, p = "a" * 60, "*a" * 30 + "b"  # the recursive version would never finish here
    for impl in (match_memo, match_table, match_rolling):
        assert impl(s, p) is False


def test_long_inputs_do_not_blow_the_stack():
    assert match_memo("a" * 1500, "*" * 1500) is True
    assert match_rolling("a" * 3000, "a*a") is True
    assert match_table("a" * 1500, "*a") is True


def test_list_matches_and_hidden_files(tmp_path):
    for n in ["a.py", "b.py", "c.txt", "config1.json", "config22.json", ".hidden.py", "py"]:
        (tmp_path / n).write_text("x")
    assert list_matches(str(tmp_path), "*.py") == ["a.py", "b.py"]
    assert list_matches(str(tmp_path), "config?.json") == ["config1.json"]
    assert list_matches(str(tmp_path), ".*.py") == [".hidden.py"]
    assert list_matches(str(tmp_path), "*") == ["a.py", "b.py", "c.txt", "config1.json", "config22.json", "py"]


def test_cli(tmp_path):
    (tmp_path / "x.md").write_text("1")
    (tmp_path / "y.txt").write_text("2")
    ok = subprocess.run([sys.executable, "globmatch.py", str(tmp_path), "*.md"], capture_output=True, text=True)
    assert ok.stdout.split() == ["x.md"] and ok.returncode == 0
    bad = subprocess.run([sys.executable, "globmatch.py"], capture_output=True, text=True)
    assert bad.returncode != 0 and "usage" in bad.stderr


def test_cli_with_only_one_argument_prints_usage_not_a_traceback(tmp_path):
    r = subprocess.run([sys.executable, "globmatch.py", str(tmp_path)], capture_output=True, text=True)
    assert r.returncode != 0 and "usage" in r.stderr and "Traceback" not in r.stderr
