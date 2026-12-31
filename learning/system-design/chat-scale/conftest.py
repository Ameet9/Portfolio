import asyncio
import os
import socket
import sys
import threading

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "mini-redis"))
from miniredis import MiniRedisServer  # noqa: E402


def free_port() -> int:
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


class RunningRedis:
    """MiniRedis on a background event loop; restartable on the same port to simulate a Redis outage."""
    def __init__(self, port: int = 0):
        self.port = port or free_port()
        self._up = False

    def start(self):
        ready = threading.Event()

        def main():
            self.loop = asyncio.new_event_loop(); asyncio.set_event_loop(self.loop)
            self.srv = MiniRedisServer(port=self.port)
            self.loop.run_until_complete(self.srv.start()); ready.set(); self.loop.run_forever()
        self.t = threading.Thread(target=main, daemon=True); self.t.start()
        assert ready.wait(5); self._up = True
        return self

    def stop(self):
        if not self._up: return
        asyncio.run_coroutine_threadsafe(self.srv.stop(), self.loop).result(5)
        self.loop.call_soon_threadsafe(self.loop.stop); self.t.join(5); self._up = False


@pytest.fixture
def redis_srv():
    r = RunningRedis().start()
    yield r
    r.stop()


import time  # noqa: E402
import uvicorn  # noqa: E402


class LiveServer:
    """A real uvicorn server (real TCP socket) in a thread; stop() kills just this instance."""
    def __init__(self, app, port=None):
        self.port = port or free_port()
        self.server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=self.port, log_level="error", lifespan="on"))
        self.thread = threading.Thread(target=self.server.run, daemon=True)

    def start(self):
        self.thread.start()
        end = time.time() + 10
        while not self.server.started:
            assert time.time() < end, "server did not start"
            time.sleep(0.02)
        return self

    def stop(self):
        self.server.should_exit = True
        self.thread.join(10)
