# Adding a column to a table that already has rows: nullable with a default, never NOT NULL straight away.
def up(conn):
    conn.execute("ALTER TABLE users ADD COLUMN name TEXT DEFAULT ''")


def down(conn):
    conn.execute("ALTER TABLE users DROP COLUMN name")
