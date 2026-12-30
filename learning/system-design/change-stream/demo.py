"""Crash-recovery demo against any Postgres: python demo.py "<dsn>"  (uses sink.db in the temp dir)."""
import pathlib, sys, tempfile
import psycopg
from changestream import Consumer, open_sink

dsn = sys.argv[1]
pg = psycopg.connect(dsn, autocommit=True, prepare_threshold=None)
pg.execute("DROP TABLE IF EXISTS products, change_log CASCADE")
pg.execute((pathlib.Path(__file__).parent / "schema.sql").read_text())
sink = open_sink(str(pathlib.Path(tempfile.mkdtemp()) / "sink.db"))
for i in range(12):
    pg.execute("INSERT INTO products (name, price_cents) VALUES (%s, %s)", (f"item{i}", 100 + i))
pg.execute("UPDATE products SET price_cents = 1 WHERE id <= 3"); pg.execute("DELETE FROM products WHERE id = 12")

def die():
    raise RuntimeError("process killed mid-batch")
try:
    Consumer(pg, sink, batch=5, before_commit=die).poll_once()
except RuntimeError as e:
    print("consumer crashed:", e)
c = Consumer(pg, sink, batch=5)
print("offset after crash (nothing was half-applied):", c.offset())
print("events applied after restart:", c.drain())
src = pg.execute("SELECT id, name, price_cents FROM products ORDER BY id").fetchall()
rep = sink.execute("SELECT id, name, price_cents FROM products WHERE deleted = 0 ORDER BY id").fetchall()
print("source rows:", len(src), " replica rows:", len(rep), " identical:", src == rep)
