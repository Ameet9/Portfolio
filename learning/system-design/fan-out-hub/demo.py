"""Real processes on real ports: users :8201 (100 ms), orders :8202 (300 ms), recommendations :8203 (100 ms, 3 s for every 4th user), BFF :8200.
Calls the BFF 20 times concurrent-mode vs sequential-mode and prints latency."""
import asyncio, os, statistics, subprocess, sys, time
import httpx

HERE = os.path.dirname(os.path.abspath(__file__))
def spawn(code): return subprocess.Popen([sys.executable, "-c", code], cwd=HERE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def serve(expr, port): return spawn(f"import uvicorn, httpx; from services import *; uvicorn.run({expr}, host='127.0.0.1', port={port}, log_level='warning')")

def bff_code(concurrent: bool, port: int) -> str:
    return serve(f"create_bff({{'users': http_dependency('users', httpx.AsyncClient(base_url='http://127.0.0.1:8201'), 1.0), "
                 f"'orders': http_dependency('orders', httpx.AsyncClient(base_url='http://127.0.0.1:8202'), 1.0), "
                 f"'recommendations': http_dependency('recommendations', httpx.AsyncClient(base_url='http://127.0.0.1:8203'), 1.0)}}, concurrent={concurrent})", port)

async def main():
    procs = [serve("create_service('users', 0.1)", 8201), serve("create_service('orders', 0.3)", 8202),
             serve("create_service('recommendations', lambda u: 3.0 if u.endswith('3') else 0.1)", 8203), bff_code(True, 8200), bff_code(False, 8210)]
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            for port in (8201, 8202, 8203, 8200, 8210):
                for _ in range(100):
                    try:
                        await c.get(f"http://127.0.0.1:{port}/openapi.json"); break
                    except httpx.HTTPError: await asyncio.sleep(0.1)
            for label, port in (("concurrent (gather)", 8200), ("sequential", 8210)):
                lat, degraded = [], 0
                for i in range(20):
                    t = time.perf_counter(); r = (await c.get(f"http://127.0.0.1:{port}/dashboard/user{i}")).json(); lat.append((time.perf_counter() - t) * 1000)
                    degraded += r["degraded"]
                print(f"{label:<20} median {statistics.median(lat):7.1f} ms  max {max(lat):7.1f} ms  degraded responses {degraded}/20")
    finally:
        for p in procs: p.terminate()
asyncio.run(main())
