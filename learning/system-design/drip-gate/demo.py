"""Fire a burst of 100 requests at a leaky bucket (capacity 20, 50 drips/s) and print what comes out. python demo.py"""
import asyncio

import httpx

from app import create_app
from dripgate import LeakyBucket

TOKEN = "demo-token-0123456789"


async def main() -> None:
    bucket = LeakyBucket(capacity=20, leak_rate=50)
    app = create_app(bucket, TOKEN)
    bucket.start()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t", headers={"Authorization": f"Bearer {TOKEN}"}) as c:
        results = await asyncio.gather(*[c.post("/request", json={"i": i}) for i in range(100)])
        codes = [r.status_code for r in results]
        print(f"burst of 100: accepted={codes.count(202)} rejected(429)={codes.count(429)}")
        await asyncio.sleep(0.6)
        m = (await c.get("/metrics")).json()
    await bucket.stop()
    print(f"processed={m['processed']}  mean drip interval={m['mean_interval']*1000:.1f} ms (target 20.0)  "
          f"stdev={m['stdev_interval']*1000:.2f} ms  max={m['max_interval']*1000:.1f} ms")


asyncio.run(main())
