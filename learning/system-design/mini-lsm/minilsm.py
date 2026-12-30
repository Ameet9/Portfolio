"""MiniLSM: a small log-structured merge tree key-value store.

Write path: append to WAL -> insert in memtable -> when big, flush to an
immutable sorted file (SSTable) -> truncate WAL.
Read path: memtable, then SSTables newest -> oldest; first hit wins. A bloom
filter per SSTable lets reads skip files that cannot contain the key.
Delete writes a tombstone (so older SSTables stay shadowed). Compaction merges
all SSTables into one, keeping only the newest version of each key and
dropping tombstones (safe because nothing older remains).
Keys and values are strings. Single process, single thread.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

TOMB = None   # value used for a deleted key


class Bloom:
    def __init__(self, nbits: int = 1024, k: int = 3) -> None:
        self.nbits, self.k, self.bits = nbits, k, bytearray((nbits + 7) // 8)

    def _positions(self, key: str):
        h = hashlib.blake2b(key.encode(), digest_size=16).digest()
        a, b = int.from_bytes(h[:8], "big"), int.from_bytes(h[8:], "big") | 1
        return [(a + i * b) % self.nbits for i in range(self.k)]

    def add(self, key: str) -> None:
        for p in self._positions(key):
            self.bits[p >> 3] |= 1 << (p & 7)

    def might_contain(self, key: str) -> bool:
        return all(self.bits[p >> 3] >> (p & 7) & 1 for p in self._positions(key))


class SSTable:
    """Immutable sorted file: one JSON array [key, value] per line."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.items: list[tuple[str, str | None]] = []
        with open(path, encoding="utf-8") as f:
            for line in f:
                k, v = json.loads(line)
                self.items.append((k, v))
        self.keys = [k for k, _ in self.items]
        self.bloom = Bloom(max(1024, len(self.keys) * 10))
        for k in self.keys:
            self.bloom.add(k)

    @staticmethod
    def write(path: Path, items: list[tuple[str, str | None]]) -> None:
        tmp = path.with_suffix(".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            for k, v in items:
                f.write(json.dumps([k, v]) + "\n")
            f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)          # a crash leaves either no file or a whole file

    def get(self, key: str) -> tuple[bool, str | None]:
        from bisect import bisect_left
        i = bisect_left(self.keys, key)
        if i < len(self.keys) and self.keys[i] == key:
            return True, self.items[i][1]
        return False, None


class MiniLSM:
    def __init__(self, directory: str | Path, memtable_limit: int = 64, fsync: bool = True) -> None:
        if memtable_limit < 1:
            raise ValueError("memtable_limit must be >= 1")
        self.dir = Path(directory)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.limit, self.fsync = memtable_limit, fsync
        self.mem: dict[str, str | None] = {}
        self.sstables: list[SSTable] = []          # oldest first
        self.table_reads = 0                       # SSTable lookups actually performed (for tests/bench)
        self._next_id = 0
        for p in sorted(self.dir.glob("sst-*.jsonl")):
            self.sstables.append(SSTable(p))
            self._next_id = max(self._next_id, int(p.stem.split("-")[1]) + 1)
        self.wal_path = self.dir / "wal.log"
        self._replay_wal()
        self.wal = open(self.wal_path, "a", encoding="utf-8", newline="\n")

    # -- recovery --------------------------------------------------------
    def _replay_wal(self) -> None:
        if not self.wal_path.exists():
            return
        good = 0
        with open(self.wal_path, "rb") as f:       # bytes: offsets must be exact, no newline translation
            for raw in f:
                try:
                    k, v = json.loads(raw.decode("utf-8"))
                except ValueError:                 # torn final write (or bad UTF-8): stop here
                    break
                self.mem[k] = v
                good += len(raw)
        with open(self.wal_path, "r+b") as f:
            f.truncate(good)                       # drop the torn tail so new appends are clean

    def _log(self, key: str, value: str | None) -> None:
        self.wal.write(json.dumps([key, value]) + "\n")
        self.wal.flush()
        if self.fsync:
            os.fsync(self.wal.fileno())

    # -- API -------------------------------------------------------------
    @staticmethod
    def _check(key: str) -> None:
        if not isinstance(key, str) or key == "":
            raise ValueError("key must be a non-empty string")

    def put(self, key: str, value: str) -> None:
        self._check(key)
        if not isinstance(value, str):
            raise ValueError("value must be a string")
        self._log(key, value)
        self.mem[key] = value
        self._maybe_flush()

    def delete(self, key: str) -> None:
        self._check(key)
        self._log(key, TOMB)
        self.mem[key] = TOMB
        self._maybe_flush()

    def get(self, key: str) -> str | None:
        self._check(key)
        if key in self.mem:
            return self.mem[key]
        for t in reversed(self.sstables):
            if not t.bloom.might_contain(key):
                continue
            self.table_reads += 1
            found, v = t.get(key)
            if found:
                return v
        return None

    def scan(self, lo: str = "", hi: str | None = None) -> list[tuple[str, str]]:
        """Live key/value pairs with lo <= key < hi, sorted. Newest version wins."""
        merged: dict[str, str | None] = {}
        for t in self.sstables:                    # oldest first so newer overwrite
            merged.update((k, v) for k, v in t.items if k >= lo and (hi is None or k < hi))
        merged.update((k, v) for k, v in self.mem.items() if k >= lo and (hi is None or k < hi))
        return sorted((k, v) for k, v in merged.items() if v is not TOMB)

    # -- flush / compaction ---------------------------------------------
    def _maybe_flush(self) -> None:
        if len(self.mem) >= self.limit:
            self.flush()

    def flush(self) -> None:
        if not self.mem:
            return
        path = self.dir / f"sst-{self._next_id:06d}.jsonl"
        self._next_id += 1
        SSTable.write(path, sorted(self.mem.items()))
        self.sstables.append(SSTable(path))
        self.mem = {}
        self.wal.close()
        open(self.wal_path, "w").close()           # data is durable in the SSTable now
        self.wal = open(self.wal_path, "a", encoding="utf-8", newline="\n")

    def compact(self) -> None:
        """Merge every SSTable into one; drop shadowed versions and tombstones."""
        self.flush()
        if len(self.sstables) < 2:
            return
        merged: dict[str, str | None] = {}
        for t in self.sstables:
            merged.update(t.items)
        live = sorted((k, v) for k, v in merged.items() if v is not TOMB)
        path = self.dir / f"sst-{self._next_id:06d}.jsonl"
        self._next_id += 1
        SSTable.write(path, live)                  # new file is complete before old ones go
        old = self.sstables
        self.sstables = [SSTable(path)]
        for t in old:
            os.unlink(t.path)

    def close(self) -> None:
        self.wal.close()
