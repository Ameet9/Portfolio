"""A dummy service instance: serves /hello, registers on startup, heartbeats on a timer,
and re-registers if the registry says it doesn't know it (registry restart / missed TTL).

    python worker.py --name hello-service --port 9001 --registry http://127.0.0.1:8500
"""
from __future__ import annotations

import argparse
import threading

import httpx
import uvicorn
from fastapi import FastAPI


class Registrar:
    def __init__(self, registry_url: str, service: str, host: str, port: int, interval: float = 5.0) -> None:
        self.url, self.service, self.host, self.port, self.interval = registry_url.rstrip("/"), service, host, port, interval
        self.instance_id: str | None = None
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def register(self) -> None:
        r = httpx.post(f"{self.url}/register", json={"service": self.service, "host": self.host, "port": self.port,
                                                     **({"instance_id": self.instance_id} if self.instance_id else {})}, timeout=2)
        r.raise_for_status()
        self.instance_id = r.json()["instance_id"]

    def start(self) -> None:
        self.register()
        def loop() -> None:
            while not self._stop.wait(self.interval):
                try:
                    r = httpx.post(f"{self.url}/heartbeat/{self.instance_id}", timeout=2)
                    if r.status_code == 404:
                        self.register()             # registry forgot us: announce ourselves again
                except Exception:
                    pass                            # registry unreachable: keep trying next tick
        self._thread = threading.Thread(target=loop, daemon=True, name="heartbeat")
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        try:
            httpx.delete(f"{self.url}/deregister/{self.instance_id}", timeout=2)   # polite goodbye on clean shutdown
        except Exception:
            pass


def create_worker(registrar: Registrar) -> FastAPI:
    app = FastAPI()

    @app.on_event("startup")
    def _up() -> None:
        registrar.start()

    @app.on_event("shutdown")
    def _down() -> None:
        registrar.stop()

    @app.get("/hello")
    def hello() -> dict:
        return {"instance_id": registrar.instance_id, "port": registrar.port}

    return app


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--name", default="hello-service"); p.add_argument("--port", type=int, required=True)
    p.add_argument("--registry", default="http://127.0.0.1:8500"); p.add_argument("--interval", type=float, default=5.0)
    a = p.parse_args()
    uvicorn.run(create_worker(Registrar(a.registry, a.name, "127.0.0.1", a.port, a.interval)),
                host="127.0.0.1", port=a.port, log_level="warning")
