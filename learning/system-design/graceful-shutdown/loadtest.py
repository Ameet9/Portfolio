"""Before/after: send steady traffic, terminate the server mid-run, count dropped requests.   python loadtest.py

A tiny "load balancer" polls /healthz/ready every 100 ms and only routes to the server while the last poll
said ready (this is what a Kubernetes Service does with a readiness probe: a not-ready pod is skipped, and
the request goes to another pod). Requests sent while the LB still believed "ready" are the interesting ones.
"""
import asyncio
import time

import httpx

import harness

SLOW_S, SEND_EVERY, POLL_EVERY, RUN_S, KILL_AT = 1.0, 0.04, 0.1, 6.0, 2.5   # per-scenario SLOW_S below


async def run(label: str, slow: float = SLOW_S, **env) -> dict:
    port = harness.free_port()
    proc = harness.start(port, SLOW_S=slow, MAX_WAIT=5, **env)
    base = f"http://127.0.0.1:{port}"
    ready = True
    res = {"ok": 0, "dropped": 0, "rerouted": 0}
    t0 = time.monotonic()

    async def poll(c):
        nonlocal ready
        while time.monotonic() - t0 < RUN_S:
            try:
                ready = (await c.get(f"{base}/healthz/ready", timeout=0.5)).status_code == 200
            except httpx.HTTPError:
                ready = False
            await asyncio.sleep(POLL_EVERY)

    async def one(c):
        try:
            r = await c.get(f"{base}/slow", timeout=10)
            res["ok" if r.status_code == 200 else "dropped"] += 1
        except httpx.HTTPError:
            res["dropped"] += 1

    async with httpx.AsyncClient(limits=httpx.Limits(max_keepalive_connections=0)) as c:   # fresh connection per request
        pt = asyncio.create_task(poll(c))
        tasks, killed = [], False
        while time.monotonic() - t0 < RUN_S - slow - 0.5:
            if not killed and time.monotonic() - t0 >= KILL_AT:
                harness.terminate(proc); killed = True
            if ready:
                tasks.append(asyncio.create_task(one(c)))
            else:
                res["rerouted"] += 1                                   # LB sent it to another pod
            await asyncio.sleep(SEND_EVERY)
        await asyncio.gather(*tasks)
        await pt
    try:
        code = proc.wait(timeout=10)
    except Exception:
        proc.kill(); code = -9
    total = res["ok"] + res["dropped"]
    print(f"{label:<10} routed {total:>3}  ok {res['ok']:>3}  DROPPED {res['dropped']:>3}  rerouted by LB {res['rerouted']:>3}  exit code {code}")
    return res


async def main() -> None:
    print(f"traffic every {SEND_EVERY*1000:.0f} ms, each request takes {SLOW_S:.0f} s, SIGTERM at t={KILL_AT}s\n")
    await run("naive", GRACEFUL=0)
    await run("graceful", DRAIN_DELAY=0.5)
    await run("no delay", DRAIN_DELAY=0)       # graceful drain but no pause for the LB to notice
    print("\nquiet pod: requests take 20 ms, so nothing is in flight at SIGTERM (the LB's stale window is the risk)")
    await run("no delay", slow=0.02, DRAIN_DELAY=0)
    await run("delay 0.5", slow=0.02, DRAIN_DELAY=0.5)


if __name__ == "__main__":
    asyncio.run(main())
