"""Run the controller against real Redis + a real cluster (UNVERIFIED here: no Redis, kubectl or Minikube was available).
   REDIS_URL=redis://localhost:6379/0 python run.py --deployment worker            # dry-run: prints the kubectl commands it WOULD run
   ... python run.py --deployment worker --apply                                     # actually calls kubectl scale"""
import argparse
import os
import time

import redis

from queuescale import Controller, KubectlScaler, Policy, RedisListDepth

ap = argparse.ArgumentParser()
ap.add_argument("--deployment", required=True)
ap.add_argument("--namespace", default="default")
ap.add_argument("--queue", default="jobs")
ap.add_argument("--per-replica", type=int, default=100)
ap.add_argument("--min", type=int, default=1)
ap.add_argument("--max", type=int, default=10)
ap.add_argument("--interval", type=float, default=5.0)
ap.add_argument("--apply", action="store_true", help="really run kubectl (default is a dry run)")
a = ap.parse_args()
ctl = Controller(RedisListDepth(redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379/0"), socket_timeout=3), a.queue),
                 KubectlScaler(a.deployment, a.namespace, dry_run=not a.apply),
                 Policy(msgs_per_replica=a.per_replica, min_replicas=a.min, max_replicas=a.max), time.monotonic)
while True:
    r = ctl.tick()
    t, depth, before, after = ctl.history[-1] if ctl.history else (0, "?", "?", "?")
    print(f"depth={depth} replicas {before} -> {after}" + ("" if a.apply else "  (dry run)") + (f"  errors={ctl.errors}" if ctl.errors else ""), flush=True)
    time.sleep(a.interval)
