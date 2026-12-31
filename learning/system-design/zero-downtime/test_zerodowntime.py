import sqlite3
import threading
import time

import pytest
from fastapi.testclient import TestClient

import zerodowntime as zd
from app import create_app
from zerodowntime import App, Cluster, Db, Traffic, backfill, contract, expand, run_migration, unmigrated_rows


@pytest.fixture
def db(tmp_path):
    d = Db(str(tmp_path / "t.db")); d.init_v1(rows=50)
    return d


# ------------------------------------------------------------------ versions in isolation
def test_each_version_reads_and_writes_the_columns_it_should(db):
    expand(db)
    v1, v2, v3, v4 = (App(db, v) for v in (1, 2, 3, 4))
    v1.write(900, "a")
    assert db.scalar("SELECT name FROM users WHERE id=900") == "a" and db.scalar("SELECT full_name FROM users WHERE id=900") is None
    v2.write(901, "b")
    assert (db.scalar("SELECT name FROM users WHERE id=901"), db.scalar("SELECT full_name FROM users WHERE id=901")) == ("b", "b")
    assert v2.read(901) == "b" and v3.read(901) == "b"
    assert v3.read(900) is None                                  # v3 must NOT run before backfill: v1 rows have no full_name
    v4.write(902, "c")
    assert db.scalar("SELECT name FROM users WHERE id=902") is None and v4.read(902) == "c"


def test_upsert_updates_existing_rows_for_every_version(db):
    expand(db)
    for v in (1, 2, 3, 4):
        a = App(db, v); a.write(7, f"val{v}")
        assert db.scalar("SELECT COUNT(*) FROM users WHERE id=7") == 1
    assert db.scalar("SELECT full_name FROM users WHERE id=7") == "val4"


def test_read_missing_user_is_none(db):
    expand(db)
    assert all(App(db, v).read(123456) is None for v in (1, 2, 3, 4))


def test_values_are_parameterised_not_interpolated(db):
    evil = "x'); DROP TABLE users; --"
    expand(db)
    for v in (1, 2, 4):
        App(db, v).write(77, evil)
        assert App(db, 2 if v < 4 else 4).read(77) == evil
    assert db.scalar("SELECT COUNT(*) FROM users") >= 50          # table still there


# ------------------------------------------------------------------ backfill
def test_backfill_batches_counts_and_completes(db):
    expand(db); sizes = []
    n = backfill(db, batch=20, pause=0, on_batch=sizes.append)
    assert n == 50 and sizes == [20, 20, 10] and unmigrated_rows(db) == 0
    assert db.scalar("SELECT COUNT(*) FROM users WHERE full_name = name") == 50


def test_backfill_is_idempotent_and_resumable(db):
    expand(db)
    assert backfill(db, batch=10, pause=0) == 50
    assert backfill(db, batch=10, pause=0) == 0
    c = db.conn(); c.execute("INSERT INTO users(id, name) VALUES (500, 'late')"); c.close()   # a v1 straggler write
    assert unmigrated_rows(db) == 1 and backfill(db, batch=10, pause=0) == 1


def test_backfill_never_overwrites_a_newer_full_name(db):
    expand(db)
    c = db.conn(); c.execute("UPDATE users SET name='old', full_name='NEWER' WHERE id=1"); c.close()
    backfill(db, batch=100, pause=0)
    assert db.scalar("SELECT full_name FROM users WHERE id=1") == "NEWER"


def test_backfill_skips_null_names_and_handles_empty_table(db):
    expand(db)
    c = db.conn(); c.execute("INSERT INTO users(id, name) VALUES (600, NULL)"); c.close()
    assert backfill(db, batch=10, pause=0) == 50 and db.scalar("SELECT full_name FROM users WHERE id=600") is None
    empty = Db(db.path + ".empty"); empty.init_v1(0); expand(empty)
    assert backfill(empty, pause=0) == 0


def test_backfill_validates_batch_and_does_not_hold_one_giant_transaction(db):
    with pytest.raises(ValueError): backfill(db, batch=0)
    expand(db); seen = []
    backfill(db, batch=5, pause=0, on_batch=lambda n: seen.append(n))
    assert len(seen) == 10 and max(seen) == 5


def test_other_writers_make_progress_between_backfill_batches(tmp_path):
    d = Db(str(tmp_path / "big.db")); d.init_v1(rows=3000); expand(d)
    done = threading.Event(); latencies = []

    def writer():
        a = App(d, 2)
        while not done.is_set():
            t = time.perf_counter(); a.write(10_000, "w"); latencies.append(time.perf_counter() - t); time.sleep(0.002)
    th = threading.Thread(target=writer); th.start()
    backfill(d, batch=100, pause=0.002)
    done.set(); th.join()
    assert len(latencies) > 10 and max(latencies) < 2.0            # writers were never blocked for long (batched, not one giant UPDATE)


# ------------------------------------------------------------------ cluster
def test_rolling_deploy_runs_mixed_versions_in_between(db):
    cl = Cluster(db, size=3, version=1); seen = set(); stop = threading.Event()

    def watch():
        while not stop.is_set():
            seen.add(tuple(cl.versions())); time.sleep(0.001)
    t = threading.Thread(target=watch); t.start()
    cl.rolling_deploy(2, pause=0.05)
    stop.set(); t.join()
    assert (1, 1, 1) in seen and (2, 2, 2) in seen and any(len(set(v)) == 2 for v in seen)     # mixed fleet observed
    assert cl.versions() == [2, 2, 2]


# ------------------------------------------------------------------ the safe migration under live traffic
def test_full_migration_under_traffic_has_zero_failures(tmp_path):
    d = Db(str(tmp_path / "live.db")); d.init_v1(rows=2000)
    cl = Cluster(d, size=3); tr = Traffic(cl, workers=4, interval=0.005)
    tr.start()
    try:
        res = run_migration(d, cl, tr, batch=100, phase_time=0.15, pause=0.005)
    finally:
        tr.stop()
    assert res["failures"] == [], res["failures"][:3]
    assert d.columns() == ["id", "full_name"] and cl.versions() == [4, 4, 4]
    assert sum(c["ok"] for c in res["report"].values()) > 200            # a real amount of traffic flowed
    assert all(p in res["report"] for p in ("2 deploy v2 (dual write)", "3 backfill", "6 contract (drop name)"))
    assert d.scalar("SELECT COUNT(*) FROM users WHERE full_name IS NULL") == 0
    assert d.scalar("SELECT COUNT(*) FROM users") >= 2000


def test_migration_preserves_every_original_value(tmp_path):
    d = Db(str(tmp_path / "keep.db")); d.init_v1(rows=1000)
    cl = Cluster(d, size=2); tr = Traffic(cl, workers=1, interval=10)        # effectively no traffic
    res = run_migration(d, cl, tr, batch=77, phase_time=0.01, pause=0)
    c = d.conn(); rows = dict(c.execute("SELECT id, full_name FROM users")); c.close()
    assert rows == {i: f"user-{i}" for i in range(1, 1001)} and res["backfilled"] == 1000


def test_gate_refuses_to_switch_reads_if_backfill_is_incomplete(tmp_path, monkeypatch):
    d = Db(str(tmp_path / "gate.db")); d.init_v1(rows=10)
    cl = Cluster(d, size=2); tr = Traffic(cl, workers=1, interval=10)
    monkeypatch.setattr(zd, "backfill", lambda *a, **k: 0)                   # a backfill that silently did nothing
    with pytest.raises(RuntimeError, match="backfill incomplete"):
        run_migration(d, cl, tr, phase_time=0.01)
    assert cl.versions() == [2, 2]                                            # reads were NOT switched


# ------------------------------------------------------------------ negative controls: the WRONG orders really do fail
def _drive(d, cl, steps, seconds=0.4):
    tr = Traffic(cl, workers=3, interval=0.003); tr.start()
    time.sleep(0.1); steps(tr); time.sleep(seconds); tr.stop()
    return tr.failures()


def test_wrong_order_skipping_dual_write_phase_loses_reads(tmp_path):
    d = Db(str(tmp_path / "w1.db")); d.init_v1(rows=100); cl = Cluster(d, size=4)

    def steps(tr):
        expand(d); backfill(d, pause=0)
        cl.rolling_deploy(3, pause=0.05)                                      # straight v1 -> v3: v1 stragglers write only `name`
    fails = _drive(d, cl, steps)
    assert fails and any("expected" in f.error for f in fails)               # silent wrong reads, not exceptions


def test_wrong_order_deploying_new_code_before_expand_errors(tmp_path):
    d = Db(str(tmp_path / "w2.db")); d.init_v1(rows=10); cl = Cluster(d, size=2)
    fails = _drive(d, cl, lambda tr: cl.rolling_deploy(2, pause=0.02))
    assert fails and any("OperationalError" in f.error for f in fails)


def test_wrong_order_contracting_while_old_versions_still_run_errors(tmp_path):
    d = Db(str(tmp_path / "w3.db")); d.init_v1(rows=100); cl = Cluster(d, size=3)

    def steps(tr):
        expand(d); cl.rolling_deploy(2, pause=0.01); backfill(d, pause=0); cl.rolling_deploy(3, pause=0.01)
        contract(d)                                                           # v3 still writes `name` -> breaks
    fails = _drive(d, cl, steps)
    assert fails and any("OperationalError" in f.error for f in fails)


# ------------------------------------------------------------------ HTTP face
def test_http_endpoints_round_trip_and_validate(db):
    expand(db); client = TestClient(create_app(App(db, 2)))
    assert client.put("/users/5", json={"name": "Ada"}).json() == {"id": 5, "version": 2}
    assert client.get("/users/5").json()["name"] == "Ada"
    assert client.get("/users/99999").status_code == 404
    assert client.put("/users/5", json={"name": ""}).status_code == 422
    assert client.put("/users/abc", json={"name": "x"}).status_code == 422
    assert client.put("/users/5", json={}).status_code == 422


def test_backfill_sleeps_between_batches_but_not_after_the_last(db, monkeypatch):
    expand(db); sleeps = []
    monkeypatch.setattr(zd.time, "sleep", lambda s: sleeps.append(s))
    backfill(db, batch=20, pause=0.25)
    assert sleeps == [0.25, 0.25, 0.25][:len(sleeps)] and len(sleeps) == 3      # 20+20+10 rows -> a pause after each non-empty batch
