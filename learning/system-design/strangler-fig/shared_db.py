"""The legacy database. During a strangler migration old and new code often share it (the classic gotcha):
the new services here read/write the SAME tables through their own mapping, so both sides stay consistent,
at the price of coupling to the legacy schema."""
import sqlite3
import threading

SCHEMA = """
CREATE TABLE IF NOT EXISTS users    (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, price_cents INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders   (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, total_cents INTEGER NOT NULL,
                                     status TEXT NOT NULL DEFAULT 'PLACED');
"""


class Db:
    def __init__(self, path: str, seed: bool = True) -> None:
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.conn.executescript(SCHEMA)
        if seed and not self.conn.execute("SELECT 1 FROM users").fetchone():
            with self.conn:
                self.conn.executemany("INSERT INTO users (name, email) VALUES (?, ?)",
                                      [("Asha Rao", "asha@example.com"), ("Ben Cole", "ben@example.com")])
                self.conn.executemany("INSERT INTO products (name, price_cents) VALUES (?, ?)",
                                      [("Keyboard", 4999), ("Mouse", 1999), ("Monitor", 18999)])
                self.conn.executemany("INSERT INTO orders (user_id, total_cents, status) VALUES (?, ?, ?)",
                                      [(1, 6998, "PLACED"), (2, 18999, "SHIPPED")])
