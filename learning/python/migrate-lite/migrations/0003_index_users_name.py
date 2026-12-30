def up(conn):
    conn.execute("CREATE INDEX idx_users_name ON users (name)")


def down(conn):
    conn.execute("DROP INDEX idx_users_name")
