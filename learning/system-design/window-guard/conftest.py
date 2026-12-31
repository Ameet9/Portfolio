import asyncio
import os
import socket
import sys
import threading

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "mini-redis"))
from miniredis import MiniRedisServer  # noqa: E402


def free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class RunningRedis:
    """MiniRedis (this repo's RESP server, NOT real Redis) on a background loop."""

    def __init__(self):
        self.port = free_port()

    def start(self):
        ready = threading.Event()

        def main():
            self.loop = asyncio.new_event_loop()
            asyncio.set_event_loop(self.loop)
            self.srv = MiniRedisServer(port=self.port)
            self.loop.run_until_complete(self.srv.start())
            ready.set()
            self.loop.run_forever()

        self.t = threading.Thread(target=main, daemon=True)
        self.t.start()
        assert ready.wait(5)
        return self

    def stop(self):
        asyncio.run_coroutine_threadsafe(self.srv.stop(), self.loop).result(5)
        self.loop.call_soon_threadsafe(self.loop.stop)
        self.t.join(5)


@pytest.fixture
def redis_srv():
    r = RunningRedis().start()
    yield r
    r.stop()
