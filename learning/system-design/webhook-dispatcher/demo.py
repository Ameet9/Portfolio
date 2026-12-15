"""In-process demo: 40 events vs a receiver that fails ~30%, hangs ~10%, and loses 10% of responses."""
import asyncio
import collections
import random
import secrets

import httpx

from dispatcher import Dispatcher
from subscriber import create_subscriber


async def main(n: int = 40) -> None:
    secret = secrets.token_bytes(32)
    sub = create_subscriber(secret, fail_rate=0.3, hang_rate=0.1, lose_response_rate=0.1, hang_s=1.0, seed=3)
    naps: list[float] = []

    async def fake_sleep(s: float) -> None:  # skip real waiting but record what we WOULD wait
        naps.append(s)

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=sub), base_url="http://sub") as client:
        d = Dispatcher(client, "http://sub/hook", secret, max_attempts=5, timeout=0.2,
                       sleep=fake_sleep, rng=random.Random(1))
        results = [await d.deliver(f"evt-{i}", {"n": i}) for i in range(n)]

    outcomes = collections.Counter(r.outcome for r in results)
    retried = sum(1 for r in results if r.attempts > 1 and r.outcome == "delivered")
    print(f"events={n} delivered={outcomes['delivered']} (after retry: {retried}) dead-lettered={outcomes['dead_lettered']}")
    print(f"receiver side effects={sub.state.process_count} duplicates ignored={sub.state.duplicates}")
    print(f"backoff waits (s), first 6: {[round(x, 2) for x in naps[:6]]}")
    for dl in d.dead_letters()[:3]:
        print("DLQ:", dl["event_id"], dl["reason"])
    ex = next(r for r in results if r.attempts > 2)
    print(f"example {ex.event_id}:", d.attempt_log(ex.event_id))


if __name__ == "__main__":
    asyncio.run(main())
