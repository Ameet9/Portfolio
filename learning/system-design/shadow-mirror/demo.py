"""Mirror traffic from a v1 FastAPI app to a v2 with a planted rounding bug."""
import asyncio, random
import httpx
from fastapi import FastAPI
from shadowmirror import Mirror, Req, Resp

v1, v2 = FastAPI(), FastAPI()

@v1.get("/price/{item}")
def p1(item: int): return {"item": item, "price": round(item * 1.15, 2)}

@v2.get("/price/{item}")
def p2(item: int):   # regression: truncates instead of rounding
    return {"item": item, "price": int(item * 1.15 * 100) / 100}

def via(app):
    client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://svc")
    async def call(req: Req) -> Resp:
        r = await client.request(req.method, req.path, headers=req.headers, content=req.body)
        return Resp(r.status_code, r.content)
    return call

async def main():
    m = Mirror(via(v1), via(v2), queue_size=2000, workers=4)
    await m.start()
    rng = random.Random(5)
    for _ in range(1000):
        await m.handle(Req("GET", f"/price/{rng.randint(1, 500)}", {"Authorization": "Bearer demo"}))
    await m.stop()
    s = m.stats
    print(f"compared {s.compared}, matches {s.matches}, mismatches {s.mismatches} ({s.mismatches / s.compared:.1%})")
    for d in list(m.diffs)[:3]:
        print(" ", d["path"], d["primary"], "vs", d["shadow"])

asyncio.run(main())
