import tempfile, time
from pathlib import Path
from minilsm import MiniLSM

def writes(fsync, n):
    with tempfile.TemporaryDirectory() as d:
        db = MiniLSM(d, memtable_limit=1000, fsync=fsync)
        t = time.perf_counter()
        for i in range(n): db.put(f"key{i:07d}", "v" * 50)
        dt = time.perf_counter() - t; db.close(); return n / dt

print("write throughput (puts/s)")
print(f"  fsync per write : {writes(True, 300):>10,.0f}")
print(f"  no fsync        : {writes(False, 20000):>10,.0f}")

with tempfile.TemporaryDirectory() as d:
    db = MiniLSM(d, memtable_limit=500, fsync=False)
    for i in range(10_000): db.put(f"key{i:07d}", "v")
    db.flush()
    n_tables = len(db.sstables)
    miss = [f"nokey{i}" for i in range(2000)]
    def probe(use_bloom):
        orig = db.sstables[0].bloom.__class__.might_contain
        if not use_bloom:
            db.sstables[0].bloom.__class__.might_contain = lambda self, k: True
        db.table_reads = 0
        t = time.perf_counter()
        for k in miss: db.get(k)
        dt = time.perf_counter() - t
        db.sstables[0].bloom.__class__.might_contain = orig
        return db.table_reads, dt
    r_b, t_b = probe(True); r_n, t_n = probe(False)
    print(f"\n2000 lookups of MISSING keys across {n_tables} SSTables")
    print(f"  with bloom   : {r_b:>6} table lookups, {t_b*1000:7.1f} ms")
    print(f"  without bloom: {r_n:>6} table lookups, {t_n*1000:7.1f} ms")
    hit = [f"key{i:07d}" for i in range(0, 10_000, 5)]
    t = time.perf_counter(); [db.get(k) for k in hit]; t1 = time.perf_counter() - t
    db.compact()
    t = time.perf_counter(); [db.get(k) for k in hit]; t2 = time.perf_counter() - t
    print(f"\n2000 lookups of PRESENT keys: {t1*1000:.1f} ms across {n_tables} tables -> {t2*1000:.1f} ms after compaction (1 table)")
    db.close()
