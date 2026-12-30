"""Start/stop a real serve.py process and send it the termination signal (shared by tests and loadtest)."""
import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx

HERE = Path(__file__).parent
WIN = os.name == "nt"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start(port: int, **env) -> subprocess.Popen:
    e = {**os.environ, "PORT": str(port), **{k: str(v) for k, v in env.items()}}
    p = subprocess.Popen([sys.executable, "serve.py"], cwd=HERE, env=e, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if WIN else 0)
    for _ in range(100):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/healthz/live", timeout=0.5).status_code == 200:
                return p
        except httpx.HTTPError:
            time.sleep(0.1)
    p.kill()
    raise RuntimeError("server did not start")


def terminate(p: subprocess.Popen) -> None:
    """SIGTERM on POSIX; CTRL_BREAK_EVENT (bound to the same handler as SIGBREAK) on Windows."""
    p.send_signal(signal.CTRL_BREAK_EVENT if WIN else signal.SIGTERM)
