"""Real processes on real ports: origin :8100 (0.3 s per request), edges :8101-8103. Drives load and prints hit ratio + latency.
Usage: python run_demo.py            (starts and stops its own servers)"""
import asyncio, os, subprocess, sys, time, statistics
import httpx
from edgecache import pick_edge

PORTS = {"origin": 8100, "edges": [8101, 8102, 8103]}
HERE = os.path.dirname(os.path.abspath(__file__))


def spawn(code: str) -> subprocess.Popen:
    return subprocess.Popen([sys.executable, "-c", code], cwd=HERE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def server(app_expr: str, port: int) -> subprocess.Popen:
    return spawn(f"import uvicorn, httpx; from app import *; uvicorn.run({app_expr}, host='127.0.0.1', port={port}, log_level='warning')")


async def main() -> None:
    procs = [server("create_origin(0.3)", PORTS["origin"])]
    for i, p in enumerate(PORTS["edges"]):
        procs.append(server(f"create_edge('e{i}', httpx.AsyncClient(base_url='http://127.0.0.1:{PORTS['origin']}'), ttl=30)", p))
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            for p in [PORTS["origin"], *PORTS["edges"]]:
                for _ in range(100):
                    try:
                        if (await c.get(f"http://127.0.0.1:{p}/stats")).status_code == 200: break
                    except httpx.HTTPError: await asyncio.sleep(0.1)
            lat = {"MISS": [], "HIT": []}
            async def one(user: int, cid: int):
                port = PORTS["edges"][pick_edge(f"user{user}", 3)]
                t = time.perf_counter(); r = await c.get(f"http://127.0.0.1:{port}/content/{cid}")
                lat.setdefault(r.json()["cache"], []).append(time.perf_counter() - t)
            # 20 users x 5 contents, 10 rounds, rounds sequential so the first round is the cold one
            for _ in range(10):
                await asyncio.gather(*[one(u, k) for u in range(20) for k in range(5)])
            print("latency by cache status (ms, median):", {k: round(statistics.median(v) * 1000, 1) for k, v in lat.items() if v})
            # sequential latency probe (no client-side queueing): one cold key, then the same key again
            port = PORTS["edges"][0]
            seq = []
            for cid in (900, 900, 900, 901, 901, 901):
                t = time.perf_counter(); r = await c.get(f"http://127.0.0.1:{port}/content/{cid}")
                seq.append((r.json()["cache"], round((time.perf_counter() - t) * 1000, 1)))
            print("sequential probe (status, ms):", seq)
            tot_req = tot_hit = 0
            for p in PORTS["edges"]:
                s = (await c.get(f"http://127.0.0.1:{p}/stats")).json(); print(s)
                tot_req += s["requests"]; tot_hit += s["hits"] + s["stale_hits"]
            o = (await c.get(f"http://127.0.0.1:{PORTS['origin']}/stats")).json()
            print(f"overall hit ratio {tot_hit / tot_req:.1%}; origin served {o['requests']} requests for {tot_req} edge requests")
    finally:
        for p in procs: p.terminate()


if __name__ == "__main__":
    asyncio.run(main())
