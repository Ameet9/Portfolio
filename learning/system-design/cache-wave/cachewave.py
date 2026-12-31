"""CacheWave: per-instance local caches kept coherent with Redis Pub/Sub invalidation (+ TTL backstop + version stamps).

            GET  -> local dict (HIT) | DB read (MISS, slow) -> fill local
            PUT  -> write DB (version += 1) -> drop OWN entry -> PUBLISH {"product_id","version","origin"} on `cache-invalidate`
 subscriber thread (per instance) -> on message from ANOTHER instance: drop that product + remember the new minimum version

Three failure modes the design answers:
 1. A message is missed (subscriber down / reconnecting)  -> TTL on every local entry bounds staleness; after a reconnect the
    whole local cache is dropped, because messages published meanwhile are gone for good (Pub/Sub has no replay).
 2. Stale-fill race: B reads the OLD row, A commits + publishes, B processes the invalidation (nothing to delete yet), THEN B stores
    the old row -> stale until TTL. Fix: each invalidation records `min_version[id]`; a fill with an older version is refused.
 3. Own echo: the origin id in the message lets the publisher skip its own invalidation.
"""
from __future__ import annotations

import json
import logging
import sqlite3
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Optional

log = logging.getLogger("cachewave")
CHANNEL = "cache-invalidate"


# ------------------------------------------------------------------ the shared "database"
class ProductDb:
    def __init__(self, path: str, read_delay: float = 0.0) -> None:
        self.path, self.read_delay = path, read_delay
        c = self._conn()
        c.execute("CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price REAL NOT NULL, version INTEGER NOT NULL)")
        c.close()

    def _conn(self) -> sqlite3.Connection:
        c = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        c.execute("PRAGMA busy_timeout=10000")
        return c

    def seed(self, n: int) -> None:
        c = self._conn()
        c.executemany("INSERT OR IGNORE INTO products(id, name, price, version) VALUES (?, ?, ?, 1)", [(i, f"product-{i}", 10.0 + i) for i in range(1, n + 1)])
        c.close()

    def read(self, pid: int) -> Optional[dict[str, Any]]:
        c = self._conn()
        try:
            row = c.execute("SELECT id, name, price, version FROM products WHERE id = ?", (pid,)).fetchone()
        finally:
            c.close()
        if self.read_delay:
            time.sleep(self.read_delay)                       # the "slow DB" (the delay is AFTER the read: the value we return can already be stale)
        return None if row is None else {"id": row[0], "name": row[1], "price": row[2], "version": row[3]}

    def update_price(self, pid: int, price: float) -> Optional[dict[str, Any]]:
        c = self._conn()
        try:
            cur = c.execute("UPDATE products SET price = ?, version = version + 1 WHERE id = ?", (price, pid))
            if cur.rowcount == 0:
                return None
            row = c.execute("SELECT id, name, price, version FROM products WHERE id = ?", (pid,)).fetchone()
        finally:
            c.close()
        return {"id": row[0], "name": row[1], "price": row[2], "version": row[3]}


# ------------------------------------------------------------------ one app instance's cache
@dataclass
class Stats:
    hits: int = 0
    misses: int = 0
    invalidations_received: int = 0
    invalidations_sent: int = 0
    stale_fills_refused: int = 0
    bad_messages: int = 0
    resubscribes: int = 0


class CacheNode:
    def __init__(self, name: str, db: ProductDb, redis_client: Any, ttl: float = 30.0, clock: Callable[[], float] = time.monotonic) -> None:
        if ttl <= 0:
            raise ValueError("ttl must be > 0")
        self.name, self.db, self.redis, self.ttl, self._clock = name, db, redis_client, ttl, clock
        self._cache: dict[int, tuple[dict[str, Any], float]] = {}
        self._min_version: dict[int, int] = {}
        self._lock = threading.Lock()
        self.stats = Stats()
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self.subscribed = threading.Event()

    # ---- reads / writes
    def get(self, pid: int) -> tuple[Optional[dict[str, Any]], str]:
        now = self._clock()
        with self._lock:
            hit = self._cache.get(pid)
            if hit and now < hit[1]:
                self.stats.hits += 1
                return hit[0], "HIT"
            self._cache.pop(pid, None)
            self.stats.misses += 1
        value = self.db.read(pid)                             # slow, outside the lock
        if value is not None:
            with self._lock:
                if value["version"] >= self._min_version.get(pid, 0):
                    self._cache[pid] = (value, self._clock() + self.ttl)
                else:
                    self.stats.stale_fills_refused += 1       # an invalidation for a NEWER version arrived while we were reading
        return value, "MISS"

    def update_price(self, pid: int, price: float) -> Optional[dict[str, Any]]:
        value = self.db.update_price(pid, price)
        if value is None:
            return None
        with self._lock:
            self._cache.pop(pid, None)
            self._min_version[pid] = max(self._min_version.get(pid, 0), value["version"])
        msg = json.dumps({"product_id": pid, "version": value["version"], "origin": self.name})
        self.redis.publish(CHANNEL, msg)                      # AFTER the commit: a subscriber that re-reads must see the new row
        self.stats.invalidations_sent += 1
        return value

    # ---- invalidation handling (also called directly by tests)
    def handle_message(self, raw: bytes | str) -> bool:
        try:
            m = json.loads(raw)
            pid, version, origin = int(m["product_id"]), int(m["version"]), str(m["origin"])
            if isinstance(m["product_id"], bool) or pid < 0 or version < 0:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            self.stats.bad_messages += 1                      # never trust the bus: malformed input is counted and ignored
            return False
        if origin == self.name:
            return False
        with self._lock:
            self._cache.pop(pid, None)
            self._min_version[pid] = max(self._min_version.get(pid, 0), version)
            self.stats.invalidations_received += 1
        return True

    def _on_connect(self, _conn: Any) -> None:
        self._on_reconnect()

    def _on_reconnect(self) -> None:
        """The connection dropped and came back: Pub/Sub has no replay, so anything published in the gap is lost for good and
        we cannot know which entries are stale -> drop them all. (Entries filled in the few ms between reconnect and resubscribe
        are covered only by the TTL backstop.)"""
        self.clear()
        self.stats.resubscribes += 1

    def clear(self) -> None:
        with self._lock:
            self._cache.clear()

    def cached_ids(self) -> set[int]:
        with self._lock:
            return set(self._cache)

    # ---- subscriber thread
    def start(self) -> "CacheNode":
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name=f"cachewave-{self.name}", daemon=True)
        self._thread.start()
        if not self.subscribed.wait(5):
            raise RuntimeError("subscriber did not start")
        return self

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(5)

    def _run(self) -> None:
        first = True
        while not self._stop.is_set():
            ps = None
            try:
                ps = self.redis.pubsub(ignore_subscribe_messages=True)
                ps.subscribe(CHANNEL)
                if not first:
                    self._on_reconnect()                      # we rebuilt the subscription ourselves after a hard failure
                first = False
                conn = getattr(ps, "connection", None)
                if conn is not None:                          # redis-py also reconnects + resubscribes BY ITSELF inside get_message();
                    conn.register_connect_callback(self._on_connect)   # (redis-py keeps only a weak ref, so it must be a bound method)
                self.subscribed.set()
                while not self._stop.is_set():
                    msg = ps.get_message(timeout=0.2)
                    if msg and msg.get("type") == "message":
                        self.handle_message(msg["data"])
            except Exception as exc:                          # noqa: BLE001 - connection lost: back off and resubscribe
                log.warning("%s: subscriber error %r, resubscribing", self.name, exc)
                self.subscribed.clear()
                self._stop.wait(0.2)
            finally:
                if ps is not None:
                    try:
                        ps.close()
                    except Exception:                         # noqa: BLE001
                        pass
