import asyncio
import os
import sys
import threading
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "mini-redis"))
redis = pytest.importorskip("redis")
from miniredis import MiniRedisServer  # noqa: E402


class _Live:
    def __enter__(self):
        ready = threading.Event()

        def main():
            self.loop = asyncio.new_event_loop()
            asyncio.set_event_loop(self.loop)
            self.srv = MiniRedisServer(active_interval=0.02)
            self.loop.run_until_complete(self.srv.start())
            ready.set()
            self.loop.run_forever()
        self.t = threading.Thread(target=main, daemon=True)
        self.t.start()
        assert ready.wait(5)
        return self.srv

    def __exit__(self, *a):
        asyncio.run_coroutine_threadsafe(self.srv.stop(), self.loop).result(5)
        self.loop.call_soon_threadsafe(self.loop.stop)
        self.t.join(5)


def _real_redis_url():
    url = os.environ.get("REDIS_URL")
    if not url:
        return None
    try:
        redis.Redis.from_url(url, socket_timeout=1).ping()
        return url
    except Exception:
        return None


@pytest.fixture(params=["miniredis"] + (["real-redis"] if _real_redis_url() else []))
def make_client(request):
    """Every test runs against MiniRedis; set REDIS_URL to a reachable real Redis to run them against it as well."""
    if request.param == "real-redis":
        url = _real_redis_url()
        yield lambda: redis.Redis.from_url(url, socket_timeout=3)
        return
    with _Live() as srv:
        yield lambda: redis.Redis(host="127.0.0.1", port=srv.port, socket_timeout=3, protocol=2)
