"""SQLite persistence. Raw SQL, parameterized queries only. Expenses are the source of
truth; balances are always recomputed from them, never stored."""
from __future__ import annotations

import sqlite3

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS groups  (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  name TEXT NOT NULL,
  UNIQUE (group_id, name));
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  paid_by INTEGER NOT NULL REFERENCES members(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS expense_splits (
  expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id),
  PRIMARY KEY (expense_id, member_id));
"""


class Store:
    def __init__(self, path: str = "spliteasy.db") -> None:
        self.conn = sqlite3.connect(path)
        self.conn.execute("PRAGMA foreign_keys = ON")
        self.conn.executescript(SCHEMA)

    def close(self) -> None:
        self.conn.close()

    def _group_id(self, name: str, create: bool) -> int:
        row = self.conn.execute("SELECT id FROM groups WHERE name = ?", (name,)).fetchone()
        if row:
            return row[0]
        if not create:
            raise KeyError(f"no such group: {name}")
        return self.conn.execute("INSERT INTO groups (name) VALUES (?)", (name,)).lastrowid

    def _member_id(self, group_id: int, name: str) -> int:
        self.conn.execute("INSERT OR IGNORE INTO members (group_id, name) VALUES (?, ?)", (group_id, name))
        return self.conn.execute(
            "SELECT id FROM members WHERE group_id = ? AND name = ?", (group_id, name)).fetchone()[0]

    def add_expense(self, group: str, paid_by: str, amount_paise: int,
                    split_among: list[str], description: str = "") -> int:
        if not group.strip() or not paid_by.strip() or not split_among:
            raise ValueError("group, payer and at least one person to split among are required")
        with self.conn:  # one transaction: all rows or none
            gid = self._group_id(group, create=True)
            payer = self._member_id(gid, paid_by)
            eid = self.conn.execute(
                "INSERT INTO expenses (group_id, paid_by, amount_paise, description) VALUES (?, ?, ?, ?)",
                (gid, payer, amount_paise, description)).lastrowid
            for name in set(split_among):
                self.conn.execute("INSERT INTO expense_splits (expense_id, member_id) VALUES (?, ?)",
                                  (eid, self._member_id(gid, name)))
        return eid

    def expenses(self, group: str) -> list[tuple[str, int, list[str]]]:
        gid = self._group_id(group, create=False)
        rows = self.conn.execute(
            """SELECT e.id, p.name, e.amount_paise, GROUP_CONCAT(m.name, char(31))
               FROM expenses e
               JOIN members p ON p.id = e.paid_by
               JOIN expense_splits s ON s.expense_id = e.id
               JOIN members m ON m.id = s.member_id
               WHERE e.group_id = ? GROUP BY e.id ORDER BY e.id""", (gid,)).fetchall()
        return [(payer, amt, names.split("\x1f")) for _, payer, amt, names in rows]

    def delete_expense(self, group: str, expense_id: int) -> bool:
        gid = self._group_id(group, create=False)
        with self.conn:
            cur = self.conn.execute("DELETE FROM expenses WHERE id = ? AND group_id = ?", (expense_id, gid))
        return cur.rowcount > 0
