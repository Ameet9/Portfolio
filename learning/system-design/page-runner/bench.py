"""500k rows: time to fetch deep pages with OFFSET vs keyset. Run: python bench.py"""
import random
import time

import pagerunner as pr

db = pr.connect()
rng = random.Random(1)
db.executemany("INSERT INTO items (created_at, title) VALUES (?, ?)", ((rng.randrange(0, 10**7), f"t{i}") for i in range(500_000)))
db.commit()
print("rows:", db.execute("SELECT COUNT(*) FROM items").fetchone()[0])
cur = None
pages = {}
offset_target = [0, 1000, 100_000, 400_000, 499_000]
for off in offset_target:
    t = time.perf_counter(); pr.page_by_offset(db, 20, off); a = (time.perf_counter() - t) * 1000
    # keyset equivalent: find the cursor for that position once (untimed), then time the fetch
    row = db.execute("SELECT created_at, id FROM items ORDER BY created_at DESC, id DESC LIMIT 1 OFFSET ?", (max(off - 1, 0),)).fetchone()
    c = pr.encode_cursor(row[0], row[1]) if off else None
    t = time.perf_counter(); pr.page_by_cursor(db, 20, c); b = (time.perf_counter() - t) * 1000
    print(f"page at offset {off:>7,}: OFFSET {a:8.2f} ms   keyset {b:6.2f} ms")
