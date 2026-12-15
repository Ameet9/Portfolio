"""Statistical check + hot-path cost, in process (no network noise).  python loadtest.py"""
import statistics
import time

from fastapi.testclient import TestClient

from app import create_app
from store import FlagStore

TOKEN = "x" * 24
H = {"X-Admin-Token": TOKEN}


def run(ttl: float):
    app = create_app(store=FlagStore(), admin_token=TOKEN, cache_ttl=ttl)
    c = TestClient(app)
    c.post("/flags", headers=H, json={"key": "new-checkout", "enabled": True, "rollout_percentage": 30})
    return app, c


app, c = run(60)

# 1) the plan's check: 1000 evaluations, 50 users. Each user must always get the same answer.
users = [f"user-{i}" for i in range(50)]
answers = {u: set() for u in users}
for i in range(1000):
    u = users[i % 50]
    answers[u].add(c.get("/evaluate/new-checkout", params={"user_id": u}).json()["enabled"])
stable = all(len(v) == 1 for v in answers.values())
on = sum(next(iter(v)) for v in answers.values())
print(f"1000 evaluations, 50 users: every user got one consistent answer: {stable}; {on}/50 users on ({on * 2}%)")
print("   (50 users is a small sample: a 30% rollout lands anywhere from about 18% to 42% here.)")

# 2) a sample big enough to say something about the percentage
big = [c.get("/evaluate/new-checkout", params={"user_id": f"user-{i}"}).json()["enabled"] for i in range(10_000)]
p = sum(big) / len(big)
sd = (0.3 * 0.7 / len(big)) ** 0.5
print(f"10,000 distinct users: {p:.1%} enabled (target 30.0%, one standard deviation = {sd:.1%})")

# 3) what does the cache buy? Database reads are exact (HTTP path); latency is measured on the evaluation
#    function itself, because the in-process test client adds ~5 ms per request and would drown the difference.
from cache import FlagCache
from evaluator import evaluate

for ttl in (60, 0):
    app2, c2 = run(ttl)
    store = app2.state.store
    base = store.reads
    for i in range(300):
        c2.get("/evaluate/new-checkout", params={"user_id": f"user-{i % 50}"})
    reads = store.reads - base
    fc = FlagCache(store.get, ttl=ttl)
    base = store.reads
    t = time.perf_counter()
    for i in range(100_000):
        evaluate(fc.get("new-checkout"), f"user-{i % 50}")
    dt = time.perf_counter() - t
    print(f"cache ttl={ttl:>2}s: 300 HTTP evaluations -> {reads:>3} database reads;  100,000 direct evaluations: "
          f"{dt / 100_000 * 1e6:6.1f} us each, {store.reads - base} database reads")
