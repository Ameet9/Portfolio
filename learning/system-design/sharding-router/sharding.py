"""Hash-based sharding router over SQLite files, plus resharding-cost analysis."""
from __future__ import annotations

import hashlib
import sqlite3
from pathlib import Path


def stable_hash(key: str) -> int:
    """Process-independent hash. Python's built-in hash() is salted per run for str."""
    return int.from_bytes(hashlib.sha256(key.encode()).digest()[:8], "big")


def shard_for(user_id: str, num_shards: int) -> int:
    if num_shards < 1:
        raise ValueError("num_shards must be >= 1")
    return stable_hash(user_id) % num_shards


class ShardedUserStore:
    def __init__(self, directory: Path, num_shards: int = 4) -> None:
        self.num_shards = num_shards
        directory.mkdir(parents=True, exist_ok=True)
        self.conns = []
        for i in range(num_shards):
            conn = sqlite3.connect(directory / f"shard_{i}.db")
            conn.execute("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL)")
            self.conns.append(conn)

    def _conn(self, user_id: str) -> sqlite3.Connection:
        return self.conns[shard_for(user_id, self.num_shards)]

    def insert_user(self, user_id: str, name: str, email: str) -> None:
        with self._conn(user_id) as c:           # parameterized: no SQL injection via user input
            c.execute("INSERT INTO users VALUES (?, ?, ?)", (user_id, name, email))

    def get_user(self, user_id: str) -> tuple | None:
        return self._conn(user_id).execute("SELECT id, name, email FROM users WHERE id = ?", (user_id,)).fetchone()

    def find_by_name(self, name: str) -> list[tuple]:
        """Scatter-gather: a non-shard-key query must hit every shard."""
        rows: list[tuple] = []
        for c in self.conns:
            rows += c.execute("SELECT id, name, email FROM users WHERE name = ?", (name,)).fetchall()
        return rows

    def counts(self) -> list[int]:
        return [c.execute("SELECT COUNT(*) FROM users").fetchone()[0] for c in self.conns]

    def close(self) -> None:
        for c in self.conns:
            c.close()


def moved_fraction(user_ids: list[str], old_n: int, new_n: int) -> float:
    """Fraction of keys whose shard changes when going from old_n to new_n shards (mod hashing)."""
    moved = sum(shard_for(u, old_n) != shard_for(u, new_n) for u in user_ids)
    return moved / len(user_ids)


class DirectoryRouter:
    """Alternative: explicit user -> shard map. Moving a user is one entry, but the directory is itself state to scale."""

    def __init__(self, num_shards: int) -> None:
        self.num_shards = num_shards
        self.directory: dict[str, int] = {}

    def assign(self, user_id: str) -> int:
        if user_id not in self.directory:
            load = [0] * self.num_shards
            for s in self.directory.values():
                load[s] += 1
            self.directory[user_id] = load.index(min(load))
        return self.directory[user_id]

    def move(self, user_id: str, shard: int) -> None:
        self.directory[user_id] = shard


if __name__ == "__main__":
    ids = [f"user-{i}" for i in range(10_000)]
    for n in (4, 5):
        counts = [0] * n
        for u in ids:
            counts[shard_for(u, n)] += 1
        print(f"{n} shards distribution: {counts}")
    print(f"4 -> 5 shards moves {moved_fraction(ids, 4, 5):.0%} of keys (ideal minimum is 20%)")
    print(f"4 -> 8 shards moves {moved_fraction(ids, 4, 8):.0%} of keys")
