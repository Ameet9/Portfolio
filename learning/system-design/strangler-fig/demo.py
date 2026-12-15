"""Real processes: legacy :8100, users-v2 :8101, orders-v2 :8102, proxy :8000. Routes change by editing a file.

    python demo.py        (~10 s). Only processes started here are stopped.
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from collections import Counter

import httpx

HERE = os.path.dirname(os.path.abspath(__file__))
procs = {}


def spawn(name, target, port, **env):
    procs[name] = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "--factory", target, "--port", str(port), "--log-level", "warning"],
        cwd=HERE, env={**os.environ, **env}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def wait(url):
    for _ in range(100):
        try:
            httpx.get(url, timeout=1); return
        except Exception:
            time.sleep(0.1)
    raise TimeoutError(url)


def show(c, path, key=None, label=""):
    r = c.get(path, headers={"X-Routing-Key": key} if key else {})
    print(f"  GET {path:<12} -> {r.status_code} served-by={r.headers['x-served-by']:<6} ({r.headers['x-route-reason']}) {label}")
    return r


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    routes = os.path.join(tmp, "routes.json")
    def set_routes(cfg):
        with open(routes, "w") as f: json.dump(cfg, f)
        os.utime(routes, ns=(0, time.time_ns()))
    set_routes({"users": {"mode": "legacy"}, "orders": {"mode": "legacy"}})
    try:
        db = {"DB_PATH": os.path.join(tmp, "legacy.db")}
        spawn("legacy", "services:legacy_app", 8100, **db)
        wait("http://127.0.0.1:8100/products")
        spawn("users", "services:users_app", 8101, **db); spawn("orders", "services:orders_app", 8102, **db)
        spawn("proxy", "proxy:build_from_env", 8000, LEGACY_URL="http://127.0.0.1:8100", USERS_URL="http://127.0.0.1:8101",
              ORDERS_URL="http://127.0.0.1:8102", ROUTES_FILE=routes)
        wait("http://127.0.0.1:8101/users"); wait("http://127.0.0.1:8102/orders"); wait("http://127.0.0.1:8000/_proxy/config")
        c = httpx.Client(base_url="http://127.0.0.1:8000", timeout=5)

        print("1) everything still on the monolith (routes: users=legacy, orders=legacy)")
        show(c, "/users/1"); show(c, "/users/999", label="<- legacy quirk: 200 with error body")

        print("\n2) edit routes.json: users -> new   (no restart)")
        set_routes({"users": {"mode": "new"}, "orders": {"mode": "legacy"}}); time.sleep(0.1)
        show(c, "/users/1"); show(c, "/users/999", label="<- proper 404 now"); show(c, "/orders/1", label="<- orders untouched")
        bad = c.post("/users", json={"name": "X", "email": "nope"})
        print(f"  POST /users bad email -> {bad.status_code} served-by={bad.headers['x-served-by']} (legacy would have accepted it)")

        print("\n3) kill the users service: GETs fall back to legacy, no outage")
        procs["users"].kill(); procs["users"].wait()
        show(c, "/users/1", label="<- fallback"); 
        w = c.post("/users", json={"name": "Y", "email": "y@x.io"})
        print(f"  POST /users while down -> {w.status_code} served-by={w.headers['x-served-by']} ({w.headers['x-route-reason']})")

        print("\n4) strangle a second endpoint with only a config edit: orders -> canary 30%")
        set_routes({"users": {"mode": "legacy"}, "orders": {"mode": "canary", "percent": 30}}); time.sleep(0.1)
        who = Counter(c.get("/orders/1", headers={"X-Routing-Key": f"user-{i}"}).headers["x-served-by"] for i in range(200))
        print(f"  200 different users -> {dict(who)}")
        again = {c.get("/orders/1", headers={"X-Routing-Key": "user-7"}).headers["x-served-by"] for _ in range(20)}
        print(f"  the same user 20 times -> {again}  (sticky)")

        print("\n5) a typo in the routes file does not break routing")
        with open(routes, "w") as f: f.write("{ oops")
        os.utime(routes, ns=(0, time.time_ns())); time.sleep(0.1)
        show(c, "/orders/1", key="user-7", label="<- last good config still in force")
    finally:
        for p in procs.values():
            p.kill()
            p.wait()
