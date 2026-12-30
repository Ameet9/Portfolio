import random

import pytest

from minilsm import Bloom, MiniLSM


@pytest.fixture
def db(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=4, fsync=False)
    yield d
    d.close()


def test_put_get_overwrite_delete(db):
    db.put("a", "1"); db.put("a", "2")
    assert db.get("a") == "2" and db.get("zzz") is None
    db.delete("a")
    assert db.get("a") is None


def test_flush_creates_sstable_and_reads_still_work(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=3, fsync=False)
    for i in range(7):
        d.put(f"k{i}", str(i))
    assert len(d.sstables) == 2 and len(d.mem) == 1
    assert [d.get(f"k{i}") for i in range(7)] == [str(i) for i in range(7)]
    d.close()


def test_tombstone_shadows_older_sstable(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=2, fsync=False)
    d.put("x", "1"); d.put("y", "1")            # flushed
    d.delete("x"); d.put("z", "1")              # tombstone flushed in newer table
    assert d.get("x") is None and d.get("y") == "1"
    d.close()


def test_crash_recovery_replays_wal(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=100, fsync=False)
    d.put("a", "1"); d.put("b", "2"); d.delete("a")
    # simulate a crash: no close(), no flush
    d2 = MiniLSM(tmp_path, memtable_limit=100, fsync=False)
    assert d2.get("a") is None and d2.get("b") == "2"
    d2.close(); d.close()


def test_torn_wal_tail_is_ignored_and_cleaned(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=100, fsync=False)
    d.put("a", "1"); d.put("b", "2"); d.close()
    with open(tmp_path / "wal.log", "ab") as f:
        f.write(b'["c", "par')                   # half-written record
    d2 = MiniLSM(tmp_path, memtable_limit=100, fsync=False)
    assert d2.get("a") == "1" and d2.get("b") == "2" and d2.get("c") is None
    d2.put("d", "4"); d2.close()
    d3 = MiniLSM(tmp_path, memtable_limit=100, fsync=False)
    assert d3.get("d") == "4" and d3.get("c") is None   # later appends were not corrupted
    d3.close()


def test_data_survives_restart_after_flush(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=2, fsync=False)
    for i in range(5):
        d.put(f"k{i}", str(i))
    d.close()
    d2 = MiniLSM(tmp_path, memtable_limit=2, fsync=False)
    assert all(d2.get(f"k{i}") == str(i) for i in range(5))
    d2.close()


def test_compaction_merges_and_drops_dead_data(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=3, fsync=False)
    for i in range(9):
        d.put(f"k{i}", "old")
    for i in range(0, 9, 2):
        d.put(f"k{i}", "new")
    d.delete("k1"); d.delete("k3")
    d.compact()
    assert len(d.sstables) == 1
    assert d.get("k0") == "new" and d.get("k5") == "old" and d.get("k1") is None
    keys = [k for k, _ in d.sstables[0].items]
    assert "k1" not in keys and "k3" not in keys           # tombstones physically gone
    assert len(list(tmp_path.glob("sst-*.jsonl"))) == 1    # old files deleted
    d.close()


def test_scan_range_merges_newest(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=2, fsync=False)
    for k, v in [("a", "1"), ("b", "1"), ("c", "1"), ("b", "2"), ("d", "1")]:
        d.put(k, v)
    d.delete("c")
    assert d.scan("a", "d") == [("a", "1"), ("b", "2")]
    assert d.scan() == [("a", "1"), ("b", "2"), ("d", "1")]
    d.close()


def test_bloom_has_no_false_negatives_and_skips_most_absent_keys():
    b = Bloom(10_000, 3)
    present = [f"key{i}" for i in range(500)]
    for k in present:
        b.add(k)
    assert all(b.might_contain(k) for k in present)
    false_pos = sum(b.might_contain(f"absent{i}") for i in range(5000))
    assert false_pos / 5000 < 0.05


def test_bloom_filter_avoids_sstable_reads_for_missing_keys(tmp_path):
    d = MiniLSM(tmp_path, memtable_limit=10, fsync=False)
    for i in range(100):
        d.put(f"k{i:03d}", "v")
    d.flush()
    d.table_reads = 0
    for i in range(1000):
        assert d.get(f"missing{i}") is None
    assert d.table_reads < 50                  # without bloom this would be 10 * 1000
    d.close()


def test_random_operations_match_a_dict_across_flush_compact_reopen(tmp_path):
    rng = random.Random(8)
    d = MiniLSM(tmp_path, memtable_limit=5, fsync=False)
    model: dict[str, str] = {}
    for step in range(1500):
        op = rng.random()
        k = f"k{rng.randrange(40)}"
        if op < 0.55:
            v = str(rng.randrange(1000)); d.put(k, v); model[k] = v
        elif op < 0.8:
            d.delete(k); model.pop(k, None)
        elif op < 0.9:
            assert d.get(k) == model.get(k)
        elif op < 0.95:
            d.compact()
        else:
            d.close(); d = MiniLSM(tmp_path, memtable_limit=5, fsync=False)
    assert d.scan() == sorted(model.items())
    assert all(d.get(k) == model.get(k) for k in (f"k{i}" for i in range(40)))
    d.close()


def test_input_validation(db):
    for bad in ("", None, 5):
        with pytest.raises(ValueError):
            db.put(bad, "v")
    with pytest.raises(ValueError):
        db.put("k", 5)
    with pytest.raises(ValueError):
        MiniLSM("x", memtable_limit=0)
