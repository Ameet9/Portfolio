import os, tempfile, time
from zerodowntime import Db, Cluster, Traffic, run_migration
d = tempfile.mkdtemp(); db = Db(os.path.join(d, "demo.db")); db.init_v1(rows=20000)
cl = Cluster(db, size=3); tr = Traffic(cl, workers=4, interval=0.1)       # one op pair every ~100 ms per worker
tr.start()
res = run_migration(db, cl, tr, batch=1000, phase_time=1.0, pause=0.05)
tr.stop()
print("backfilled rows:", res["backfilled"], "| columns now:", db.columns())
for ph, c in sorted(res["report"].items()):
    tot = c["ok"] + c["failed"]; print(f"{ph:<28} ok={c['ok']:>4} failed={c['failed']:>3}  error rate {c['failed']/tot:.1%}")
print("failures:", len(res["failures"]))
