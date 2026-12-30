"""python serve.py            graceful (default)
   GRACEFUL=0 python serve.py   naive: exits the instant it gets the signal (the baseline that drops requests)

Env: PORT (8500), SLOW_S (3), DRAIN_DELAY (2), MAX_WAIT (10), GRACEFUL (1)
Windows cannot catch SIGTERM (os.kill(SIGTERM) there is a hard kill), so the same handler is also bound to
SIGBREAK; send it with CTRL_BREAK_EVENT. On Linux/macOS (and in Kubernetes) it is a plain SIGTERM.
"""
from __future__ import annotations

import asyncio
import contextlib
import os
import signal
import sys

import uvicorn

from app import create_app
from graceful import GracefulShutdown

STOP_SIGNALS = [signal.SIGINT, signal.SIGTERM] + ([signal.SIGBREAK] if hasattr(signal, "SIGBREAK") else [])


class Server(uvicorn.Server):
    def __init__(self, config, state: GracefulShutdown, graceful: bool) -> None:
        super().__init__(config)
        self.state, self.graceful = state, graceful
        self.loop: asyncio.AbstractEventLoop | None = None

    async def startup(self, sockets=None):
        self.loop = asyncio.get_running_loop()
        await super().startup(sockets)

    def _on_signal(self, sig, frame) -> None:
        if not self.graceful:
            os._exit(0)                                       # naive: die now, in-flight requests are cut off
        if self.state.draining:                               # second signal = operator is impatient
            os._exit(1)
        def stop() -> None:
            if self.state.abandoned:                          # we already waited max_wait for stragglers and gave up:
                print(f"exit: outcome={self.state.outcome} abandoned={self.state.abandoned}", flush=True)
                os._exit(3)                                   # leave NOW, non-zero (a SIGKILL would come anyway); uvicorn's
            self.should_exit = True                           # own cancel-and-wait can hang on a cancelled connection
        if self.loop is not None:
            self.loop.call_soon_threadsafe(self.state.begin, stop)
        else:
            self.should_exit = True

    @contextlib.contextmanager
    def capture_signals(self):                                # replace uvicorn's "stop immediately" handlers
        old = {s: signal.signal(s, self._on_signal) for s in STOP_SIGNALS}
        try:
            yield
        finally:
            for s, h in old.items():
                signal.signal(s, h)


def main() -> None:
    graceful = os.environ.get("GRACEFUL", "1") != "0"
    state = GracefulShutdown(drain_delay=float(os.environ.get("DRAIN_DELAY", "2")), max_wait=float(os.environ.get("MAX_WAIT", "10")))
    config = uvicorn.Config(create_app(state), host="127.0.0.1", port=int(os.environ.get("PORT", "8500")),
                            log_level="warning", timeout_graceful_shutdown=int(state.max_wait) + 5)
    Server(config, state, graceful).run()
    print(f"exit: outcome={state.outcome} abandoned={state.abandoned}", flush=True)
    sys.exit(0)


if __name__ == "__main__":
    main()
