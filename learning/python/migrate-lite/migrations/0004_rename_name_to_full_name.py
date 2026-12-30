def up(conn):
    conn.execute("ALTER TABLE users RENAME COLUMN name TO full_name")


def down(conn):
    conn.execute("ALTER TABLE users RENAME COLUMN full_name TO name")
