import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import MAX_VALUES, app, summarize
from slimlint import context_size, is_ignored, lint, parse, rules

HERE = Path(__file__).parent
V1 = (HERE / "Dockerfile.v1").read_text(encoding="utf-8")
V2 = (HERE / "Dockerfile").read_text(encoding="utf-8")
IGNORE = (HERE / ".dockerignore").read_text(encoding="utf-8")


# --- the app being containerised ---------------------------------------------------------------------------

def test_health_and_stats():
    c = TestClient(app)
    assert c.get("/health").json() == {"status": "ok"}
    r = c.post("/stats", json=[1, 2, 3, 4])
    assert r.status_code == 200 and r.json()["n"] == 4 and r.json()["mean"] == 2.5
    assert r.json()["std"] == pytest.approx(math.sqrt(1.25))


def test_stats_validation():
    c = TestClient(app)
    assert c.post("/stats", json=[]).status_code == 422
    assert c.post("/stats", json=["a"]).status_code == 422
    assert c.post("/stats", json=[0.0] * (MAX_VALUES + 1)).status_code == 413
    assert c.post("/stats", json=[0.0] * MAX_VALUES).status_code == 200
    assert c.post("/stats", content="[1, NaN]", headers={"content-type": "application/json"}).status_code in (422, 400)


def test_summarize_single_value():
    assert summarize([5.0]) == {"n": 1, "mean": 5.0, "std": 0.0}


# --- parsing -----------------------------------------------------------------------------------------------

def test_parse_stages_continuations_and_comments():
    st = parse("# c\nARG V=1\nFROM python:3.12 AS b\nRUN a \\\n  # inner comment\n  && b\nFROM python:3.12-slim\nCOPY --from=b /x /y\n")
    assert [s.name for s in st] == ["b", None]
    assert st[0].instructions[0].args.replace("  ", " ") == "a && b" or "a" in st[0].instructions[0].args
    assert "&& b" in st[0].instructions[0].args
    assert st[1].tag == "3.12-slim" and st[0].tag == "3.12"


def test_parse_errors():
    for bad in ("", "RUN x\n", "FROM\n"):
        with pytest.raises(ValueError):
            parse(bad)


def test_tag_extraction_handles_registries_digests_and_ports():
    assert parse("FROM registry.local:5000/team/app:1.2\n")[0].tag == "1.2"
    assert parse("FROM python\n")[0].tag is None
    assert parse("FROM python@sha256:abc\n")[0].tag is None


# --- the two real Dockerfiles in this project ----------------------------------------------------------------

def test_v1_naive_dockerfile_has_each_classic_problem():
    assert rules(lint(V1)) == {"single-stage", "full-base-runtime", "cache-order", "pip-cache", "root-user"}


def test_v2_multistage_dockerfile_is_clean():
    assert lint(V2, IGNORE) == []


def test_v2_really_copies_only_the_install_prefix_and_app_from_build_context():
    st = parse(V2)
    assert [s.name for s in st] == ["builder", None]
    final_copies = [i.args for i in st[1].instructions if i.op == "COPY"]
    assert final_copies == ["--from=builder /install /usr/local", "app/ ./app/"]
    assert not any("COPY . " in f"COPY {a}" for a in final_copies)


# --- each rule fires on its own and stays quiet when fixed ----------------------------------------------------

def one(rule, bad, good, ignore=None):
    assert rule in rules(lint(bad, ignore)), bad
    assert rule not in rules(lint(good, ignore)), good


BASE = "FROM python:3.12-slim AS b\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nFROM python:3.12-slim\nCOPY --from=b /a /b\nUSER app\n"


def test_baseline_is_clean():
    assert lint(BASE) == []


def test_rule_unpinned_base():
    one("unpinned-base", BASE.replace("python:3.12-slim AS", "python:latest AS"), BASE)
    one("unpinned-base", BASE.replace("FROM python:3.12-slim AS", "FROM python AS"), BASE)
    assert "unpinned-base" not in rules(lint(BASE.replace("python:3.12-slim AS b", "python@sha256:abc AS b")))
    assert "unpinned-base" not in rules(lint("FROM scratch\nUSER 1\n"))


def test_rule_full_base_runtime():
    one("full-base-runtime", BASE.replace("FROM python:3.12-slim\n", "FROM python:3.12\n"), BASE)
    for ok in ("python:3.12-alpine", "gcr.io/distroless/python3", "scratch"):
        assert "full-base-runtime" not in rules(lint(BASE.replace("FROM python:3.12-slim\n", f"FROM {ok}\n")))


def test_rule_single_stage_and_unused_stage():
    one("single-stage", "FROM python:3.12-slim\nUSER app\n", BASE)
    one("stage-unused", BASE.replace("COPY --from=b /a /b\n", "COPY . .\n"), BASE)


def test_rule_cache_order():
    bad = "FROM python:3.12-slim\nCOPY . .\nRUN pip install --no-cache-dir -r requirements.txt\nUSER a\n"
    good = "FROM python:3.12-slim\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nUSER a\n"
    one("cache-order", bad, good)
    assert "cache-order" in rules(lint(bad.replace("COPY . .", "COPY ./ /app/").replace("./ /app/", ". /app/")))


def test_rule_pip_cache_and_env_escape_hatch():
    bad = "FROM python:3.12-slim\nRUN pip install flask\nUSER a\n"
    one("pip-cache", bad, bad.replace("pip install flask", "pip install --no-cache-dir flask"))
    assert "pip-cache" not in rules(lint("FROM python:3.12-slim\nENV PIP_NO_CACHE_DIR=1\nRUN pip install flask\nUSER a\n"))


def test_rule_apt_hygiene():
    bad = "FROM debian:12-slim\nRUN apt-get update && apt-get install -y curl\nUSER a\n"
    assert {"apt-recommends", "apt-lists"} <= rules(lint(bad))
    good = "FROM debian:12-slim\nRUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*\nUSER a\n"
    assert not ({"apt-recommends", "apt-lists"} & rules(lint(good)))


def test_rule_root_user():
    one("root-user", "FROM python:3.12-slim\n", "FROM python:3.12-slim\nUSER app\n")
    assert "root-user" in rules(lint("FROM python:3.12-slim\nUSER root\n"))
    assert "root-user" in rules(lint("FROM python:3.12-slim\nUSER 0:0\n"))
    assert "root-user" in rules(lint("FROM python:3.12-slim\nUSER app\nUSER root\n"))  # the last USER wins
    assert "root-user" not in rules(lint("FROM python:3.12-slim\nUSER 10001:10001\n"))


def test_rule_dockerignore_missing():
    assert {f.message for f in lint(BASE, ".git\n") if f.rule == "dockerignore-missing"} == {
        ".dockerignore does not exclude __pycache__", ".dockerignore does not exclude .venv"}
    assert lint(BASE, ".git\n**/__pycache__\n.venv\n") == []
    assert lint(BASE) == []  # not supplied -> not checked


# --- .dockerignore matching ----------------------------------------------------------------------------------

@pytest.mark.parametrize("path,expected", [
    (".git/config", True), (".gitignore", True), ("app/main.py", False), ("app/__pycache__/x.pyc", True),
    ("__pycache__/x.pyc", True), ("a/b/__pycache__/x.pyc", True), ("mod.pyc", True), ("app/mod.pyc", False),
    ("test_app.py", True), ("app/test_app.py", False), ("README.md", True), ("docs/README.md", False),
    (".venv/bin/python", True), ("requirements.txt", False), ("Dockerfile.v1", True), ("Dockerfile", False),
])
def test_is_ignored_with_the_projects_dockerignore(path, expected):
    assert is_ignored(path, IGNORE) is expected


def test_negation_and_last_match_wins():
    ig = "*.md\n!README.md\n"
    assert is_ignored("notes.md", ig) and not is_ignored("README.md", ig)
    # order matters: the later *.md re-excludes README.md
    assert is_ignored("README.md", "!README.md\n*.md\n")


def test_directory_patterns_exclude_everything_beneath():
    assert is_ignored("build/out/a.o", "build/\n") and is_ignored("build", "build\n") and not is_ignored("rebuild/a", "build\n")
    assert not is_ignored("x/y.txt", "# comment\n\n")


def test_context_size_counts_only_what_is_sent(tmp_path):
    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "main.py").write_bytes(b"x" * 100)
    (tmp_path / "requirements.txt").write_bytes(b"y" * 50)
    (tmp_path / ".git" / "objects").mkdir(parents=True)
    (tmp_path / ".git" / "objects" / "pack").write_bytes(b"z" * 10_000)
    (tmp_path / ".venv" / "lib").mkdir(parents=True)
    (tmp_path / ".venv" / "lib" / "big.so").write_bytes(b"w" * 5_000)
    assert context_size(str(tmp_path)) == (4, 15_150)
    assert context_size(str(tmp_path), ".git\n.venv\n") == (2, 150)
    assert context_size(str(tmp_path), "") == context_size(str(tmp_path))


def test_this_projects_own_context_is_small_with_its_dockerignore():
    all_files, all_bytes = context_size(str(HERE))
    kept_files, kept_bytes = context_size(str(HERE), IGNORE)
    assert kept_files < all_files and kept_bytes < all_bytes
    print(f"context: {all_files} files / {all_bytes} bytes -> {kept_files} files / {kept_bytes} bytes with .dockerignore")


def test_registry_with_port_and_no_tag_has_no_tag():
    assert parse("FROM registry.local:5000/app\n")[0].tag is None


@pytest.mark.parametrize("copy", ["COPY . .", "COPY ./ /app/", "COPY * /app/", "ADD . /app"])
def test_cache_order_detects_every_broad_copy_form(copy):
    assert "cache-order" in rules(lint(f"FROM python:3.12-slim\n{copy}\nRUN pip install --no-cache-dir x\nUSER a\n"))


def test_cache_order_ignores_broad_copies_from_other_stages_and_covers_other_package_managers():
    ok = "FROM node:20-slim AS b\nRUN npm ci\nFROM node:20-slim\nCOPY --from=b . /x\nRUN npm install\nUSER a\n"
    assert "cache-order" not in rules(lint(ok))
    bad = "FROM node:20-slim\nCOPY . .\nRUN npm ci\nUSER a\n"
    assert "cache-order" in rules(lint(bad))


def test_question_mark_matches_exactly_one_non_slash_character():
    assert is_ignored("a1.txt", "a?.txt\n") and not is_ignored("a.txt", "a?.txt\n") and not is_ignored("a/.txt", "a?.txt\n")


def test_a_line_starting_with_hash_is_a_comment_not_a_pattern():
    assert not is_ignored("#note", "#note\n")
