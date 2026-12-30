import sqlite3
import subprocess
import sys
import threading
from pathlib import Path

import pytest

from migratelite import MigrationError, Migrator, discover, main

HERE = Path(__file__).parent
SAMPLE = HERE / "migrations"


def write(d: Path, name: str, up: str, down: str | None = "pass") -> None:
    body = f"def up(conn):\n    {up}\n"
    if down is not None:
        body += f"\ndef down(conn):\n    {down}\n"
    (d / name).write_text(body)


@pytest.fixture
def env(tmp_path):
    mdir = tmp_path / "m"; mdir.mkdir()
    return tmp_path / "t.db", mdir


def tables(db):
    with sqlite3.connect(db) as c:
        return {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")} - {"schema_migrations"}


def recorded(db):
    with sqlite3.connect(db) as c:
        return [r[0] for r in c.execute("SELECT version FROM schema_migrations ORDER BY version")]


def test_up_applies_in_order_records_each_and_is_idempotent(env):
    db, m = env
    write(m, "0002_b.py", "conn.execute('CREATE TABLE b (x)')", "conn.execute('DROP TABLE b')")
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')", "conn.execute('DROP TABLE a')")
    mg = Migrator(db, m)
    assert mg.up() == ["0001_a", "0002_b"] and tables(db) == {"a", "b"} and recorded(db) == ["0001", "0002"]
    assert mg.up() == [] and recorded(db) == ["0001", "0002"]


def test_failing_migration_rolls_back_its_own_changes_and_keeps_earlier_ones(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")
    write(m, "0002_bad.py", "conn.execute('CREATE TABLE half (x)'); conn.execute('INSERT INTO nope VALUES (1)')")
    write(m, "0003_c.py", "conn.execute('CREATE TABLE c (x)')")
    with pytest.raises(MigrationError, match="0002_bad failed and was rolled back"):
        Migrator(db, m).up()
    assert tables(db) == {"a"} and recorded(db) == ["0001"]          # no 'half' table, no record, 0003 never ran


def test_hard_crash_mid_migration_leaves_no_partial_schema(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")
    write(m, "0002_crash.py", "conn.execute('CREATE TABLE b (x)'); import os; os._exit(1)")
    r = subprocess.run([sys.executable, str(HERE / "migratelite.py"), "--db", str(db), "--dir", str(m), "up"], capture_output=True)
    assert r.returncode == 1
    assert tables(db) == {"a"} and recorded(db) == ["0001"]          # SQLite discarded the open transaction
    (m / "0002_crash.py").unlink()
    write(m, "0002_ok.py", "conn.execute('CREATE TABLE b (x)')")
    assert Migrator(db, m).up() == ["0002_ok"]                        # resumable from a known state


def test_down_reverses_the_last_n_in_reverse_order(env):
    db, m = env
    for i, t in enumerate("abc", 1):
        write(m, f"000{i}_{t}.py", f"conn.execute('CREATE TABLE {t} (x)')", f"conn.execute('DROP TABLE {t}')")
    mg = Migrator(db, m); mg.up()
    assert mg.down(2) == ["0003_c", "0002_b"] and tables(db) == {"a"} and recorded(db) == ["0001"]
    assert mg.down(5) == ["0001_a"] and tables(db) == set()
    assert mg.down() == []


def test_down_refuses_up_front_when_any_target_has_no_down(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')", "conn.execute('DROP TABLE a')")
    write(m, "0002_b.py", "conn.execute('CREATE TABLE b (x)')", down=None)
    mg = Migrator(db, m); mg.up()
    with pytest.raises(MigrationError, match="no down"):
        mg.down(2)
    assert tables(db) == {"a", "b"}                                   # nothing was rolled back (preflight)


def test_dry_run_changes_nothing(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")
    mg = Migrator(db, m)
    assert mg.up(dry_run=True) == ["0001_a"] and tables(db) == set() and recorded(db) == []
    mg.up(); assert mg.down(dry_run=True) == ["0001_a"] and tables(db) == {"a"}


def test_status_shows_applied_pending_modified_missing(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")
    write(m, "0002_b.py", "conn.execute('CREATE TABLE b (x)')")
    mg = Migrator(db, m); mg.up()
    write(m, "0003_c.py", "conn.execute('CREATE TABLE c (x)')")
    assert [s for *_, s in mg.status()] == ["applied", "applied", "pending"]
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x, y)')")         # edited after it ran
    assert mg.status()[0][2] == "modified"
    (m / "0002_b.py").unlink()
    assert mg.status()[1][2] == "missing"


def test_editing_an_applied_migration_is_refused(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")
    Migrator(db, m).up()
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x, sneaky)')")
    with pytest.raises(MigrationError, match="modified after it ran"):
        Migrator(db, m).up()


def test_missing_file_for_an_applied_migration_is_refused(env):
    db, m = env
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")
    Migrator(db, m).up()
    (m / "0001_a.py").unlink()
    with pytest.raises(MigrationError, match="has no file"):
        Migrator(db, m).up()


def test_a_new_migration_numbered_before_the_latest_applied_is_refused(env):
    db, m = env
    write(m, "0002_b.py", "conn.execute('CREATE TABLE b (x)')")
    Migrator(db, m).up()
    write(m, "0001_a.py", "conn.execute('CREATE TABLE a (x)')")           # someone merged an old branch
    with pytest.raises(MigrationError, match="older than the newest applied"):
        Migrator(db, m).up()


def test_bad_names_and_duplicate_versions_are_rejected(env):
    db, m = env
    (m / "create_users.py").write_text("def up(c): pass")
    with pytest.raises(MigrationError, match="must be named"):
        discover(m)
    (m / "create_users.py").unlink()
    write(m, "0001_a.py", "pass"); write(m, "0001_other.py", "pass")
    with pytest.raises(MigrationError, match="duplicate version 0001"):
        discover(m)


def test_file_without_up_is_rejected(env):
    db, m = env
    (m / "0001_a.py").write_text("x = 1\n")
    with pytest.raises(MigrationError, match="must define up"):
        Migrator(db, m).up()


def test_two_runners_at_once_apply_each_migration_exactly_once(env):
    db, m = env
    write(m, "0001_counter.py", "conn.execute('CREATE TABLE counter (n)'); conn.execute('INSERT INTO counter VALUES (0)')")
    for i in range(2, 7):
        write(m, f"000{i}_bump{i}.py", "conn.execute('UPDATE counter SET n = n + 1')")
    errors, results = [], []
    def run():
        try:
            results.append(Migrator(db, m).up())
        except Exception as e:
            errors.append(e)
    ts = [threading.Thread(target=run) for _ in range(4)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert errors == []
    with sqlite3.connect(db) as c:
        assert c.execute("SELECT n FROM counter").fetchone()[0] == 5          # each bump ran once, not once per runner
    assert sum(len(r) for r in results) == 6 and recorded(db) == [f"000{i}" for i in range(1, 7)]


def test_the_real_sample_migrations_roundtrip(tmp_path):
    db = tmp_path / "s.db"
    mg = Migrator(db, SAMPLE)
    assert len(mg.up()) == 4
    with sqlite3.connect(db) as c:
        c.execute("INSERT INTO users (email, full_name) VALUES ('a@x.io', 'Ada')")
        assert [r[1] for r in c.execute("PRAGMA table_info(users)")] == ["id", "email", "full_name"]
        assert c.execute("SELECT name FROM sqlite_master WHERE name='idx_users_name'").fetchone()
    mg.down(4)
    assert tables(db) == set() and recorded(db) == []


def test_cli_exit_codes_and_output(tmp_path, capsys):
    db = str(tmp_path / "c.db")
    assert main(["--db", db, "--dir", str(SAMPLE), "status"]) == 0
    assert "4 pending" in capsys.readouterr().out
    assert main(["--db", db, "--dir", str(SAMPLE), "up"]) == 0
    assert main(["--db", db, "--dir", str(SAMPLE), "down", "0"]) == 1
    assert "steps must be" in capsys.readouterr().err
    assert main(["--db", db, "--dir", str(tmp_path / "nope"), "up"]) == 1
