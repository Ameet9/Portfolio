"""Real processes: 1 registry + 3 workers. Hard-kill one worker and watch the registry drop it after the TTL.

    python demo.py          (takes ~15 s; registry TTL 6 s, heartbeat every 1 s)
Only the processes this script starts are stopped.
"""
import os
import subprocess
import sys
import time
from collections import Counter

import httpx

from client import DiscoveryClient

REG = "http://127.0.0.1:8500"
HERE = os.path.dirname(os.path.abspath(__file__))
procs: list[subprocess.Popen] = []


def spawn(*args, env=None):
    p = subprocess.Popen([sys.executable, *args], cwd=HERE, env={**os.environ, **(env or {})},
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    procs.append(p)
    return p


def wait_for(fn, timeout=15, step=0.2):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn(): return True
        except Exception:
            pass
        time.sleep(step)
    raise TimeoutError


def hits(client, n=9):
    c = Counter(client.call("/hello")["port"] for _ in range(n))
    return dict(sorted(c.items()))


try:
    spawn("-m", "uvicorn", "--factory", "app:create_app", "--port", "8500", "--log-level", "warning",
          env={"REGISTRY_TTL": "6"})
    wait_for(lambda: httpx.get(f"{REG}/services", timeout=1).status_code == 200)
    workers = {p: spawn("worker.py", "--port", str(p), "--interval", "1") for p in (9001, 9002, 9003)}
    wait_for(lambda: len(httpx.get(f"{REG}/discover/hello-service", timeout=1).json()["instances"]) == 3)
    client = DiscoveryClient(REG, "hello-service", refresh_interval=1)

    print("3 workers registered. 9 client calls, counted per worker port:", hits(client))

    t0 = time.time()
    workers[9002].kill()                                    # crash: no goodbye, no deregister
    print(f"\nkilled worker :9002 (hard kill)")
    seen_gone = None
    while time.time() - t0 < 14:
        live = sorted(i["port"] for i in httpx.get(f"{REG}/discover/hello-service").json()["instances"])
        t = time.time() - t0
        print(f"  t={t:4.1f}s  /discover -> {live}")
        if 9002 not in live:
            seen_gone = t
            break
        time.sleep(1)
    print(f"\nregistry stopped returning :9002 after {seen_gone:.1f}s (TTL was 6 s)" if seen_gone else "NOT removed in time")
    print("9 more client calls:", hits(client))
finally:
    for p in procs:
        p.kill()
