"""Minimal queue worker for the Kubernetes demo (UNVERIFIED against a real Redis: none was available when this was written).
Pops jobs with BRPOP, 'works' for WORK_SECONDS, exits cleanly on SIGTERM (so scale-down never kills a job half way)."""
import os
import signal
import time

import redis

stop = False
signal.signal(signal.SIGTERM, lambda *_: globals().__setitem__("stop", True))
r = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://redis:6379/0"), socket_timeout=10)
work = float(os.environ.get("WORK_SECONDS", "0.5"))
while not stop:
    item = r.brpop("jobs", timeout=2)           # returns None on timeout so we re-check `stop` regularly
    if item:
        time.sleep(work)
