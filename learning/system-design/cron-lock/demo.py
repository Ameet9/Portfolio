"""Compare strategies. Uses a real Redis if REDIS_URL is set, else the bundled MiniRedis (../mini-redis).
   python demo.py [--cycles 12] [--period 1.0]      (period 10 and cycles 12 = the 2-minute run from the plan)"""
import argparse
import asyncio
import os
import sys
import threading
import uuid
from pathlib import Path

import redis

from cronlock import simulate

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "mini-redis"))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cycles", type=int, default=10)
    ap.add_argument("--period", type=float, default=1.0)
    ap.add_argument("--replicas", type=int, default=3)
    a = ap.parse_args()
    url, server = os.environ.get("REDIS_URL"), None
    if url:
        make = lambda: redis.Redis.from_url(url, socket_timeout=3)
        print(f"using real Redis at REDIS_URL")
    else:
        from miniredis import MiniRedisServer
        ready, box = threading.Event(), {}

        def run():
            loop = asyncio.new_event_loop(); asyncio.set_event_loop(loop)
            box["srv"] = MiniRedisServer(active_interval=0.05); loop.run_until_complete(box["srv"].start()); ready.set(); loop.run_forever()
        threading.Thread(target=run, daemon=True).start(); ready.wait(5)
        make = lambda: redis.Redis(host="127.0.0.1", port=box["srv"].port, socket_timeout=3, protocol=2)
        print("using bundled MiniRedis (not a real Redis)")
    ttl = a.period * 0.8
    for strat, jit in (("none", 0.0), ("lock_release", a.period * 0.4), ("lock_ttl_only", a.period * 0.4), ("window_key", a.period * 0.4)):
        r = simulate(make, strat, replicas=a.replicas, cycles=a.cycles, period=a.period, ttl=ttl, job_time=a.period * 0.05, jitter=jit,
                     key=f"cronlock:demo:{uuid.uuid4().hex}")
        pc = r.per_cycle()
        print(f"{strat:<14} runs/cycle={pc}  ->  {'EXACTLY ONCE every cycle' if pc == [1] * a.cycles else 'NOT exactly-once (min %d, max %d)' % (min(pc), max(pc))}")


if __name__ == "__main__":
    main()
