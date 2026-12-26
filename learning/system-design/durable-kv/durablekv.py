"""DurableKV: a tiny key-value store with a write-ahead log (WAL), crash recovery and checkpoints.

Write path (the whole idea):  validate -> append log record -> flush -> fsync -> ONLY THEN update memory.
Recovery:  load the last checkpoint snapshot, then replay the log records after it.

Each log line is ``<crc32 hex> <json>``. The checksum lets recovery tell a clean record from a torn
one (the process died halfway through writing a line) and stop at the first bad record instead of
loading garbage.
"""
from __future__ import annotations

import json
import os
import zlib
from pathlib import Path
from typing import Any

MAX_KEY_LEN = 256
Json = Any


def _encode(record: dict[str, Json]) -> bytes:
    body = json.dumps(record, separators=(",", ":"), sort_keys=True)
    return f"{zlib.crc32(body.encode()):08x} {body}\n".encode()


def _decode(line: bytes) -> dict[str, Json] | None:
    """Return the record, or None if the line is torn/corrupt."""
    if not line.endswith(b"\n"):            # no newline: the write was cut off
        return None
    try:
        text = line[:-1].decode()
        crc, body = text.split(" ", 1)
        if int(crc, 16) != zlib.crc32(body.encode()):
            return None
        rec = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        return None
    return rec if isinstance(rec, dict) and "seq" in rec and rec.get("op") in ("set", "del") else None


def _check_key(key: str) -> None:
    if not isinstance(key, str) or not key or len(key) > MAX_KEY_LEN:
        raise ValueError(f"key must be a non-empty string of at most {MAX_KEY_LEN} chars")


def _fsync_dir(path: Path) -> None:
    """Make a rename/create durable. Not supported on Windows, where it is skipped."""
    if os.name == "nt":
        return
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


class DurableKV:
    """Directory layout: ``wal.log`` (append-only) and ``snapshot.json`` (last checkpoint)."""

    def __init__(self, directory: str | Path, *, fsync: bool = True, checkpoint_every: int | None = None) -> None:
        self.dir = Path(directory)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.wal_path = self.dir / "wal.log"
        self.snap_path = self.dir / "snapshot.json"
        self.fsync = fsync                      # False only to show what fsync costs / protects
        self.checkpoint_every = checkpoint_every
        self.data: dict[str, Json] = {}
        self.seq = 0                            # sequence number of the last applied record
        self.recovered = {"from_snapshot": 0, "replayed": 0, "discarded_tail_bytes": 0}
        self._since_checkpoint = 0
        self._recover()
        self._log = open(self.wal_path, "ab")

    # ---- recovery -------------------------------------------------------------------------
    def _recover(self) -> None:
        if self.snap_path.exists():
            snap = json.loads(self.snap_path.read_text())
            self.data, self.seq = snap["data"], snap["seq"]
            self.recovered["from_snapshot"] = len(self.data)
        if not self.wal_path.exists():
            return
        good_end = 0
        with open(self.wal_path, "rb") as f:
            while True:
                line = f.readline()
                if not line:
                    break
                rec = _decode(line)
                if rec is None:
                    break                        # torn or corrupt: everything after it is untrusted
                good_end = f.tell()
                if rec["seq"] <= self.seq:       # already inside the snapshot (crash during checkpoint)
                    continue
                self._apply(rec)
                self.recovered["replayed"] += 1
        size = self.wal_path.stat().st_size
        if good_end < size:                      # cut the damaged tail so new records follow clean ones
            self.recovered["discarded_tail_bytes"] = size - good_end
            with open(self.wal_path, "r+b") as f:
                f.truncate(good_end)
                os.fsync(f.fileno())

    def _apply(self, rec: dict[str, Json]) -> None:
        if rec["op"] == "set":
            self.data[rec["key"]] = rec["value"]
        else:
            self.data.pop(rec["key"], None)
        self.seq = rec["seq"]

    # ---- writes ---------------------------------------------------------------------------
    def _append(self, record: dict[str, Json]) -> None:
        self._log.write(_encode(record))
        self._log.flush()                        # Python buffer -> OS page cache
        if self.fsync:
            os.fsync(self._log.fileno())         # OS page cache -> the device. THIS is durability.

    def set(self, key: str, value: Json) -> None:
        _check_key(key)
        json.dumps(value)                        # reject unserialisable values BEFORE logging anything
        rec = {"seq": self.seq + 1, "op": "set", "key": key, "value": value}
        self._append(rec)                        # 1. log first
        self._apply(rec)                         # 2. then memory
        self._maybe_checkpoint()

    def delete(self, key: str) -> None:
        _check_key(key)
        rec = {"seq": self.seq + 1, "op": "del", "key": key}
        self._append(rec)
        self._apply(rec)
        self._maybe_checkpoint()

    def get(self, key: str, default: Json = None) -> Json:
        return self.data.get(key, default)

    # ---- checkpoint -----------------------------------------------------------------------
    def _maybe_checkpoint(self) -> None:
        self._since_checkpoint += 1
        if self.checkpoint_every and self._since_checkpoint >= self.checkpoint_every:
            self.checkpoint()

    def checkpoint(self) -> None:
        """Snapshot atomically (temp file + fsync + rename), then truncate the log.

        Crash-safe at every step: before the rename the old snapshot + full log still describe the
        state; after the rename but before truncation, replay skips records with seq <= snapshot seq.
        """
        tmp = self.snap_path.with_suffix(".tmp")
        with open(tmp, "w") as f:
            json.dump({"seq": self.seq, "data": self.data}, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.snap_path)          # atomic on POSIX and Windows
        _fsync_dir(self.dir)
        self._log.close()
        with open(self.wal_path, "wb") as f:     # truncate
            os.fsync(f.fileno())
        self._log = open(self.wal_path, "ab")
        self._since_checkpoint = 0

    def log_size(self) -> int:
        return self.wal_path.stat().st_size

    def close(self) -> None:
        self._log.close()


class VolatileKV:
    """Step 1 baseline: a plain dict. It is fast and it loses everything on a crash."""

    def __init__(self) -> None:
        self.data: dict[str, Json] = {}

    def set(self, key: str, value: Json) -> None:
        self.data[key] = value
