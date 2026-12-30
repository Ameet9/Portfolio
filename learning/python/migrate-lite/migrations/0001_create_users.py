def up(conn):
    conn.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE)")


def down(conn):
    conn.execute("DROP TABLE users")
