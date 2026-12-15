"""Render the Nginx config and run nginx/origin as subprocesses for the experiment."""
from __future__ import annotations

import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent

LOCK_ON = "proxy_cache_lock on;\n            proxy_cache_lock_timeout 5s;"
STALE_ON = "proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;"


def render(port: int, origin: str, ttl: int, lock: bool, stale: bool, cache_dir: str, pidlog: str) -> str:
    text = (HERE / "nginx.conf.tpl").read_text()
    for k, v in {"@PORT@": str(port), "@ORIGIN@": origin, "@TTL@": str(ttl),
                 "@LOCK@": LOCK_ON if lock else "proxy_cache_lock off;",
                 "@STALE@": STALE_ON if stale else "# proxy_cache_use_stale not enabled",
                 "@CACHE_DIR@": cache_dir, "@PIDLOG@": pidlog}.items():
        text = text.replace(k, v)
    return text


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_port(port: int, timeout: float = 15) -> None:
    end = time.time() + timeout
    while time.time() < end:
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                return
        time.sleep(0.1)
    raise RuntimeError(f"port {port} never opened")


def find_nginx() -> str | None:
    return os.environ.get("NGINX_BIN") or shutil.which("nginx")


class Origin:
    def __init__(self, delay: float = 2.0) -> None:
        self.port, self.delay, self.proc = free_port(), delay, None

    def start(self) -> "Origin":
        env = dict(os.environ, ORIGIN_DELAY=str(self.delay))
        self.proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "origin:app", "--port", str(self.port),
                                      "--log-level", "warning"], cwd=HERE, env=env)
        wait_port(self.port)
        return self

    def stop(self) -> None:
        if self.proc:
            self.proc.terminate()
            self.proc.wait(timeout=10)
            self.proc = None


class Nginx:
    def __init__(self, workdir: Path, origin_port: int, ttl: int, lock: bool, stale: bool) -> None:
        self.bin, self.prefix, self.port = find_nginx(), workdir, free_port()
        if not self.bin:
            raise RuntimeError("nginx not found: set NGINX_BIN or put nginx on PATH")
        for d in ("conf", "logs", "temp", "cache"):
            (workdir / d).mkdir(parents=True, exist_ok=True)
        conf = render(self.port, f"127.0.0.1:{origin_port}", ttl, lock, stale,
                      (workdir / "cache").as_posix(), (workdir / "logs").as_posix())
        (workdir / "conf" / "nginx.conf").write_text(conf)
        self.proc = None

    def start(self) -> "Nginx":
        subprocess.run([self.bin, "-p", str(self.prefix), "-t"], check=True, capture_output=True)
        self.proc = subprocess.Popen([self.bin, "-p", str(self.prefix)], cwd=self.prefix)
        wait_port(self.port)
        return self

    def stop(self) -> None:
        subprocess.run([self.bin, "-p", str(self.prefix), "-s", "stop"], capture_output=True)
        if self.proc:
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
            self.proc = None

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"
