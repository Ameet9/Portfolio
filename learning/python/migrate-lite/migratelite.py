"""MigrateLite: a tiny Alembic/Flyway for SQLite.

A migration is a file ``NNNN_name.py`` defining ``up(conn)`` and ``down(conn)``.
The database remembers its own history in ``schema_migrations``, so the tool is stateless and safe to re-run.

Safety rules (each one is a real incident class):
- every migration runs inside ONE transaction together with its bookkeeping row: either the schema change AND
  the record are committed, or neither. A crash can never leave "half applied" or "applied but unrecorded".
- ``BEGIN IMMEDIATE`` takes the write lock first, then re-reads what is applied, so two runners started at the same
  time cannot both apply the same migration.
- applied migrations carry a sha256 checksum; editing one after the fact is refused (add a new migration instead).
- migration files are Python code you wrote and review (like Alembic's). Only ``NNNN_name.py`` names are loaded.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import re
import sqlite3
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

NAME_RE = re.compile(r"^(\d{4})_([a-z0-9_]+)\.py$")


class MigrationError(Exception):
    pass


@dataclass(frozen=True)
class Migration:
    version: str
    name: str
    path: Path
    checksum: str

    def load(self) -> tuple[Callable, Callable | None]:
        spec = importlib.util.spec_from_file_location(f"_migration_{self.version}", self.path)
        if spec is None or spec.loader is None:
            raise MigrationError(f"cannot load {self.path.name}")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        up = getattr(mod, "up", None)
        if not callable(up):
            raise MigrationError(f"{self.path.name} must define up(conn)")
        down = getattr(mod, "down", None)
        return up, down if callable(down) else None


def discover(directory: Path) -> list[Migration]:
    found: dict[str, Migration] = {}
    for p in sorted(directory.glob("*.py")):
        m = NAME_RE.match(p.name)
        if not m:
            if p.name != "__init__.py":
                raise MigrationError(f"{p.name}: migration files must be named NNNN_name.py (e.g. 0001_create_users.py)")
            continue
        version, name = m.groups()
        if version in found:
            raise MigrationError(f"duplicate version {version}: {found[version].path.name} and {p.name}")
        found[version] = Migration(version, name, p, hashlib.sha256(p.read_bytes()).hexdigest())
    return [found[v] for v in sorted(found)]


class Migrator:
    def __init__(self, db: str | Path, directory: str | Path, *, busy_timeout_s: float = 10.0) -> None:
        self.db = str(db)
        self.dir = Path(directory)
        if not self.dir.is_dir():
            raise MigrationError(f"migrations directory not found: {self.dir}")
        self.busy_timeout_s = busy_timeout_s

    # ---- plumbing -------------------------------------------------------------------------
    def _connect(self) -> sqlite3.Connection:
        # isolation_level=None: no implicit transactions, so BEGIN/COMMIT below are the only ones
        conn = sqlite3.connect(self.db, isolation_level=None, timeout=self.busy_timeout_s)
        conn.execute("""CREATE TABLE IF NOT EXISTS schema_migrations (
            version TEXT PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)""")
        return conn

    @staticmethod
    def _applied(conn: sqlite3.Connection) -> dict[str, tuple[str, str]]:
        return {v: (n, c) for v, n, c in conn.execute("SELECT version, name, checksum FROM schema_migrations ORDER BY version")}

    def _validate(self, files: list[Migration], applied: dict[str, tuple[str, str]]) -> None:
        by_version = {m.version: m for m in files}
        for v, (name, checksum) in applied.items():
            if v not in by_version:
                raise MigrationError(f"applied migration {v}_{name} has no file: the migrations folder does not match the database")
            if by_version[v].checksum != checksum:
                raise MigrationError(f"applied migration {v}_{name} was modified after it ran (checksum mismatch); write a new migration instead")
        if applied:
            last = max(applied)
            late = [m.version for m in files if m.version not in applied and m.version < last]
            if late:
                raise MigrationError(f"migration(s) {', '.join(late)} are older than the newest applied one ({last}); renumber them")

    # ---- commands -------------------------------------------------------------------------
    def status(self) -> list[tuple[str, str, str]]:
        """(version, name, state) with state in applied | pending | modified | missing."""
        files = discover(self.dir)
        with self._conn() as conn:
            applied = self._applied(conn)
        by_version = {m.version: m for m in files}
        rows = []
        for v in sorted(set(by_version) | set(applied)):
            if v not in by_version:
                state, name = "missing", applied[v][0]
            elif v not in applied:
                state, name = "pending", by_version[v].name
            else:
                state, name = ("applied" if by_version[v].checksum == applied[v][1] else "modified"), by_version[v].name
            rows.append((v, name, state))
        return rows

    def up(self, *, dry_run: bool = False) -> list[str]:
        files = discover(self.dir)
        with self._conn() as conn:
            self._validate(files, self._applied(conn))
            plan = [m for m in files if m.version not in self._applied(conn)]
            if dry_run:
                return [f"{m.version}_{m.name}" for m in plan]
            done = []
            for m in plan:
                up, _ = m.load()
                if self._apply(conn, m, up):
                    done.append(f"{m.version}_{m.name}")
            return done

    def down(self, steps: int = 1, *, dry_run: bool = False) -> list[str]:
        if steps < 1:
            raise MigrationError("steps must be >= 1")
        files = {m.version: m for m in discover(self.dir)}
        with self._conn() as conn:
            applied = self._applied(conn)
            self._validate(list(files.values()), applied)
            targets = [files[v] for v in sorted(applied, reverse=True)[:steps]]
            loaded = []
            for m in targets:                                    # preflight: refuse BEFORE changing anything
                _, down = m.load()
                if down is None:
                    raise MigrationError(f"{m.version}_{m.name} has no down(); it cannot be rolled back")
                loaded.append((m, down))
            if dry_run:
                return [f"{m.version}_{m.name}" for m, _ in loaded]
            for m, down in loaded:
                self._revert(conn, m, down)
            return [f"{m.version}_{m.name}" for m, _ in loaded]

    # ---- one migration = one transaction --------------------------------------------------
    def _apply(self, conn: sqlite3.Connection, m: Migration, up: Callable) -> bool:
        conn.execute("BEGIN IMMEDIATE")                          # take the write lock FIRST
        try:
            if conn.execute("SELECT 1 FROM schema_migrations WHERE version = ?", (m.version,)).fetchone():
                conn.execute("ROLLBACK")                         # another runner got here first
                return False
            up(conn)
            conn.execute("INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)",
                         (m.version, m.name, m.checksum, datetime.now(timezone.utc).isoformat()))
            conn.execute("COMMIT")
            return True
        except BaseException as exc:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            if isinstance(exc, (MigrationError, KeyboardInterrupt, SystemExit)):
                raise
            raise MigrationError(f"{m.version}_{m.name} failed and was rolled back: {exc}") from exc

    def _revert(self, conn: sqlite3.Connection, m: Migration, down: Callable) -> None:
        conn.execute("BEGIN IMMEDIATE")
        try:
            down(conn)
            conn.execute("DELETE FROM schema_migrations WHERE version = ?", (m.version,))
            conn.execute("COMMIT")
        except BaseException as exc:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise MigrationError(f"rolling back {m.version}_{m.name} failed and was undone: {exc}") from exc

    def _conn(self):
        import contextlib
        return contextlib.closing(self._connect())


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="migratelite")
    ap.add_argument("--db", required=True, help="SQLite file")
    ap.add_argument("--dir", default="migrations", help="migrations folder (default: ./migrations)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    up = sub.add_parser("up", help="apply all pending migrations"); up.add_argument("--dry-run", action="store_true")
    dn = sub.add_parser("down", help="roll back the last N migrations (default 1)"); dn.add_argument("steps", nargs="?", type=int, default=1); dn.add_argument("--dry-run", action="store_true")
    sub.add_parser("status", help="show applied vs pending, without running anything")
    a = ap.parse_args(argv)
    try:
        mg = Migrator(a.db, a.dir)
        if a.cmd == "status":
            rows = mg.status()
            for v, n, s in rows:
                print(f"  {v}  {n:<28} {s}")
            print(f"{sum(s == 'pending' for *_, s in rows)} pending, {sum(s == 'applied' for *_, s in rows)} applied")
        elif a.cmd == "up":
            res = mg.up(dry_run=a.dry_run)
            print(("would apply: " if a.dry_run else "applied: ") + (", ".join(res) or "nothing (already up to date)"))
        else:
            res = mg.down(a.steps, dry_run=a.dry_run)
            print(("would roll back: " if a.dry_run else "rolled back: ") + ", ".join(res or ["nothing"]))
        return 0
    except MigrationError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
