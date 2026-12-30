"""SecretVault core: dynamic credentials with TTL leases.

Lease lifecycle: issued -> active -> (renewed)* -> expired | revoked.
Leases live in SQLite (parameterised queries only). The "database being protected"
is FakeDatabase, an in-memory credential store; the vault creates and destroys
credentials in it. Passwords are returned once at issue time and never stored in
the lease table; FakeDatabase keeps only a salted hash.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
import threading
import time
from dataclasses import dataclass
from typing import Callable

MIN_TTL, MAX_TTL = 1, 3600
MAX_LIFETIME = 24 * 3600          # a lease can never be renewed past this total age


class LeaseError(Exception):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code            # "not_found" | "gone"


def generate_credential() -> tuple[str, str]:
    """Random, unique username/password pair from the OS CSPRNG (never `random`)."""
    return "v-" + secrets.token_hex(6), secrets.token_urlsafe(24)


class FakeDatabase:
    """Stands in for the real database whose access we gate."""

    def __init__(self) -> None:
        self._users: dict[str, tuple[bytes, bytes]] = {}   # username -> (salt, hash)
        self._lock = threading.Lock()

    @staticmethod
    def _hash(salt: bytes, password: str) -> bytes:
        return hashlib.scrypt(password.encode(), salt=salt, n=2 ** 12, r=8, p=1)

    def create_user(self, username: str, password: str) -> None:
        salt = secrets.token_bytes(16)
        with self._lock:
            self._users[username] = (salt, self._hash(salt, password))

    def drop_user(self, username: str) -> None:
        with self._lock:
            self._users.pop(username, None)

    def has_user(self, username: str) -> bool:
        with self._lock:
            return username in self._users

    def user_count(self) -> int:
        with self._lock:
            return len(self._users)

    def check_password(self, username: str, password: str) -> bool:
        with self._lock:
            row = self._users.get(username)
        if row is None:
            return False
        return hmac.compare_digest(row[1], self._hash(row[0], password))


@dataclass(frozen=True)
class Lease:
    lease_id: str
    username: str
    issued_at: float
    ttl_seconds: int
    expires_at: float
    revoked: bool

    def state(self, now: float) -> str:
        if self.revoked:
            return "revoked"
        return "expired" if now >= self.expires_at else "active"


class Vault:
    def __init__(self, db_path: str = ":memory:", clock: Callable[[], float] = time.time,
                 database: FakeDatabase | None = None) -> None:
        self.clock = clock
        self.target = database or FakeDatabase()
        self._lock = threading.Lock()
        self._sql = sqlite3.connect(db_path, check_same_thread=False)
        self._sql.execute("""CREATE TABLE IF NOT EXISTS leases (
            lease_id TEXT PRIMARY KEY, username TEXT NOT NULL, issued_at REAL NOT NULL,
            ttl_seconds INTEGER NOT NULL, expires_at REAL NOT NULL, revoked INTEGER NOT NULL DEFAULT 0)""")

    @staticmethod
    def _ttl(ttl_seconds: object) -> int:
        if isinstance(ttl_seconds, bool) or not isinstance(ttl_seconds, int) or not MIN_TTL <= ttl_seconds <= MAX_TTL:
            raise ValueError(f"ttl_seconds must be an integer in [{MIN_TTL}, {MAX_TTL}]")
        return ttl_seconds

    def _row(self, lease_id: str) -> Lease | None:
        r = self._sql.execute(
            "SELECT lease_id, username, issued_at, ttl_seconds, expires_at, revoked FROM leases WHERE lease_id = ?",
            (lease_id,)).fetchone()
        return Lease(r[0], r[1], r[2], r[3], r[4], bool(r[5])) if r else None

    # -- operations --------------------------------------------------------
    def issue(self, ttl_seconds: int) -> tuple[Lease, str]:
        ttl = self._ttl(ttl_seconds)
        username, password = generate_credential()
        self.target.create_user(username, password)
        now, lease_id = self.clock(), secrets.token_urlsafe(12)
        with self._lock:
            self._sql.execute("INSERT INTO leases VALUES (?, ?, ?, ?, ?, 0)",
                              (lease_id, username, now, ttl, now + ttl))
            self._sql.commit()
        return Lease(lease_id, username, now, ttl, now + ttl, False), password

    def renew(self, lease_id: str, ttl_seconds: int | None = None) -> Lease:
        """New expiry = now + ttl, capped at issued_at + MAX_LIFETIME. One atomic UPDATE,
        so two racing renewals cannot stack: each sets the expiry from *now*, and
        a revoked or expired lease matches no row."""
        now = self.clock()
        with self._lock:
            cur = self._row(lease_id)
            if cur is None:
                raise LeaseError("not_found")
            ttl = self._ttl(ttl_seconds if ttl_seconds is not None else cur.ttl_seconds)
            res = self._sql.execute(
                "UPDATE leases SET expires_at = MIN(? + ?, issued_at + ?), ttl_seconds = ? "
                "WHERE lease_id = ? AND revoked = 0 AND expires_at > ?",
                (now, ttl, MAX_LIFETIME, ttl, lease_id, now))
            self._sql.commit()
            if res.rowcount == 0:
                raise LeaseError("gone")
            return self._row(lease_id)  # type: ignore[return-value]

    def revoke(self, lease_id: str) -> Lease:
        with self._lock:
            cur = self._row(lease_id)
            if cur is None:
                raise LeaseError("not_found")
            self._sql.execute("UPDATE leases SET revoked = 1 WHERE lease_id = ?", (lease_id,))
            self._sql.commit()
        self.target.drop_user(cur.username)        # kill the credential immediately
        return self._row(lease_id)  # type: ignore[return-value]

    def get(self, lease_id: str) -> Lease:
        with self._lock:
            lease = self._row(lease_id)
        if lease is None:
            raise LeaseError("not_found")
        return lease

    def sweep(self) -> int:
        """Revoke every lease past its expiry and destroy its credential. Returns the count."""
        now = self.clock()
        with self._lock:
            rows = self._sql.execute(
                "SELECT lease_id, username FROM leases WHERE revoked = 0 AND expires_at <= ?", (now,)).fetchall()
            for lease_id, _ in rows:
                self._sql.execute("UPDATE leases SET revoked = 1 WHERE lease_id = ?", (lease_id,))
            self._sql.commit()
        for _, username in rows:
            self.target.drop_user(username)
        return len(rows)

    def connect(self, username: str, password: str) -> bool:
        """What the protected database does on login. Also checks the lease expiry itself
        (defence in depth): a dead sweeper must not let an expired credential keep working."""
        now = self.clock()
        with self._lock:
            row = self._sql.execute(
                "SELECT expires_at, revoked FROM leases WHERE username = ?", (username,)).fetchone()
        if row is None or row[1] or now >= row[0]:
            return False
        return self.target.check_password(username, password)

    def list_leases(self) -> list[Lease]:
        with self._lock:
            rows = self._sql.execute(
                "SELECT lease_id, username, issued_at, ttl_seconds, expires_at, revoked FROM leases ORDER BY issued_at").fetchall()
        return [Lease(r[0], r[1], r[2], r[3], r[4], bool(r[5])) for r in rows]
