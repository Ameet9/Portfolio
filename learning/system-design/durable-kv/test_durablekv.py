import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from durablekv import DurableKV, VolatileKV, _decode, _encode


def reopen(path, **kw):
    return DurableKV(path, **kw)


def test_baseline_dict_has_nothing_after_restart():
    VolatileKV().set("a", 1)
    assert VolatileKV().data == {}


def test_set_get_delete_roundtrip_across_restart(tmp_path):
    kv = DurableKV(tmp_path)
    kv.set("a", 1); kv.set("b", {"x": [1, 2]}); kv.set("a", 2); kv.delete("b")
    kv.close()
    kv2 = reopen(tmp_path)
    assert kv2.data == {"a": 2}
    assert kv2.get("missing", "dflt") == "dflt"
    assert kv2.recovered["replayed"] == 4


def test_log_record_is_written_before_memory_is_updated(tmp_path, monkeypatch):
    kv = DurableKV(tmp_path)
    seen = {}
    orig = kv._apply

    def spy(rec):
        seen["log_at_apply_time"] = kv.wal_path.read_bytes()
        orig(rec)
    monkeypatch.setattr(kv, "_apply", spy)
    kv.set("k", "v")
    assert b'"key":"k"' in seen["log_at_apply_time"]      # already on disk when memory changed


def test_fsync_called_per_write_and_can_be_disabled(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(os, "fsync", lambda fd: calls.append(fd))
    kv = DurableKV(tmp_path)
    kv.set("a", 1); kv.set("b", 2)
    assert len(calls) == 2
    calls.clear()
    kv2 = DurableKV(tmp_path / "fast", fsync=False)
    kv2.set("a", 1)
    assert calls == []


def test_failed_append_leaves_memory_untouched(tmp_path, monkeypatch):
    kv = DurableKV(tmp_path)
    kv.set("a", 1)
    monkeypatch.setattr(os, "fsync", lambda fd: (_ for _ in ()).throw(OSError("disk full")))
    with pytest.raises(OSError):
        kv.set("b", 2)
    assert "b" not in kv.data and kv.seq == 1


def test_validation_happens_before_anything_is_logged(tmp_path):
    kv = DurableKV(tmp_path)
    for bad in ("", "k" * 257, 5):
        with pytest.raises(ValueError):
            kv.set(bad, 1)  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        kv.set("ok", object())
    assert kv.log_size() == 0


def test_torn_last_record_is_discarded_and_earlier_ones_survive(tmp_path):
    kv = DurableKV(tmp_path)
    kv.set("a", 1); kv.set("b", 2)
    kv.close()
    full = _encode({"seq": 3, "op": "set", "key": "c", "value": 3})
    with open(tmp_path / "wal.log", "ab") as f:
        f.write(full[: len(full) // 2])                     # process died mid-line
    kv2 = reopen(tmp_path)
    assert kv2.data == {"a": 1, "b": 2}
    assert kv2.recovered["discarded_tail_bytes"] == len(full) // 2
    kv2.set("d", 4); kv2.close()                              # new records must follow clean ones
    assert reopen(tmp_path).data == {"a": 1, "b": 2, "d": 4}


def test_every_possible_cut_point_recovers_a_clean_prefix(tmp_path):
    base = tmp_path / "base"
    kv = DurableKV(base)
    expected = []
    for i in range(5):
        kv.set(f"k{i}", i)
        expected.append(dict(kv.data))
    kv.close()
    raw = (base / "wal.log").read_bytes()
    for cut in range(len(raw) + 1):
        d = tmp_path / f"c{cut}"
        d.mkdir()
        (d / "wal.log").write_bytes(raw[:cut])
        got = DurableKV(d).data
        assert got in ([{}] + expected), f"cut at {cut} produced a state that never existed: {got}"


def test_flipped_byte_stops_replay_at_the_damage(tmp_path):
    kv = DurableKV(tmp_path)
    for i in range(4):
        kv.set(f"k{i}", i)
    kv.close()
    raw = bytearray((tmp_path / "wal.log").read_bytes())
    lines = bytes(raw).split(b"\n")
    pos = len(lines[0]) + 1 + len(lines[1]) + 1 + 12           # inside record #3's JSON body
    raw[pos] ^= 0x01
    (tmp_path / "wal.log").write_bytes(bytes(raw))
    assert reopen(tmp_path).data == {"k0": 0, "k1": 1}


def test_decode_rejects_garbage():
    for bad in (b"", b"\n", b"zz {}\n", b"00000000 {not json}\n", b"nonewline"):
        assert _decode(bad) is None
    assert _decode(_encode({"seq": 1, "op": "set", "key": "a", "value": 1}))["key"] == "a"
    assert _decode(_encode({"seq": 1, "op": "evil", "key": "a"})) is None


def test_checkpoint_truncates_log_and_recovery_uses_snapshot(tmp_path):
    kv = DurableKV(tmp_path, checkpoint_every=10)
    for i in range(25):
        kv.set(f"k{i}", i)
    kv.close()
    assert (tmp_path / "snapshot.json").exists()
    kv2 = reopen(tmp_path)
    assert len(kv2.data) == 25
    assert kv2.recovered == {"from_snapshot": 20, "replayed": 5, "discarded_tail_bytes": 0}


def test_log_stays_bounded_with_checkpointing(tmp_path):
    a = DurableKV(tmp_path / "a", fsync=False)
    b = DurableKV(tmp_path / "b", fsync=False, checkpoint_every=50)
    for i in range(2000):
        a.set("hot", i); b.set("hot", i)
    assert b.log_size() < a.log_size() / 10


def test_crash_between_snapshot_rename_and_log_truncate_does_not_double_apply(tmp_path):
    kv = DurableKV(tmp_path)
    kv.set("n", 1); kv.set("n", 2); kv.delete("gone")
    old_log = (tmp_path / "wal.log").read_bytes()
    kv.checkpoint(); kv.close()
    (tmp_path / "wal.log").write_bytes(old_log)               # truncation never happened
    kv2 = reopen(tmp_path)
    assert kv2.data == {"n": 2} and kv2.seq == 3 and kv2.recovered["replayed"] == 0


def test_crash_before_snapshot_rename_ignores_the_temp_file(tmp_path):
    kv = DurableKV(tmp_path)
    kv.set("a", 1); kv.close()
    (tmp_path / "snapshot.tmp").write_text('{"seq": 99, "data": {"bogus": true}')   # half-written
    assert reopen(tmp_path).data == {"a": 1}


def test_real_process_hard_kill_loses_no_acknowledged_write(tmp_path):
    child = (
        "import os,sys\nfrom durablekv import DurableKV\nkv=DurableKV(sys.argv[1])\n"
        "for i in range(200):\n    kv.set(f'k{i}', i)\n    print('acked', i, flush=True)\n"
        "    if i == 137: os._exit(1)\n"
    )
    r = subprocess.run([sys.executable, "-c", child, str(tmp_path)], capture_output=True, text=True, cwd=Path(__file__).parent)
    assert r.returncode == 1
    acked = [int(x.split()[1]) for x in r.stdout.split("\n") if x.startswith("acked")]
    assert acked[-1] == 137
    kv = DurableKV(tmp_path)
    assert all(kv.get(f"k{i}") == i for i in acked) and len(kv.data) == 138


def test_writes_after_recovery_continue_the_sequence(tmp_path):
    kv = DurableKV(tmp_path); kv.set("a", 1); kv.close()
    kv2 = reopen(tmp_path); kv2.set("b", 2); kv2.close()
    assert [json.loads(l.split(b" ", 1)[1])["seq"] for l in (tmp_path / "wal.log").read_bytes().splitlines()] == [1, 2]
