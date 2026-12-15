"""Start both servers as real processes on loopback, call each N times, compare."""
from __future__ import annotations

import argparse
import json
import socket
import statistics
import subprocess
import sys
import time

import grpc
import httpx

import orders_pb2 as pb
import orders_pb2_grpc as pb_grpc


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


def stats(samples_ms: list[float]) -> str:
    s = sorted(samples_ms)
    return f"avg {statistics.fmean(s):.3f} ms  p50 {s[len(s)//2]:.3f}  p95 {s[int(len(s)*0.95)]:.3f}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("-n", type=int, default=1000)
    n = ap.parse_args().n
    rp, gp = free_port(), free_port()
    procs = [subprocess.Popen([sys.executable, "-m", "uvicorn", "rest_service:app", "--port", str(rp), "--log-level", "warning"]),
             subprocess.Popen([sys.executable, "grpc_service.py", str(gp)], stdout=subprocess.DEVNULL)]
    try:
        wait_port(rp); wait_port(gp)
        ids = [(i % 10) + 1 for i in range(n)]
        with httpx.Client(base_url=f"http://127.0.0.1:{rp}") as http, grpc.insecure_channel(f"127.0.0.1:{gp}") as ch:
            stub = pb_grpc.OrderServiceStub(ch)
            for i in range(1, 11):                       # warm-up: connections, imports, JIT-ish caches
                http.get(f"/orders/{i}"); stub.GetOrder(pb.OrderRequest(id=i))
            rest_ms, grpc_ms = [], []
            for i in ids:
                t = time.perf_counter(); http.get(f"/orders/{i}").raise_for_status(); rest_ms.append((time.perf_counter() - t) * 1000)
            for i in ids:
                t = time.perf_counter(); stub.GetOrder(pb.OrderRequest(id=i)); grpc_ms.append((time.perf_counter() - t) * 1000)
            jb = len(http.get("/orders/3").content)
            pbb = len(stub.GetOrder(pb.OrderRequest(id=3)).SerializeToString())
            compact = len(json.dumps(json.loads(http.get("/orders/3").content), separators=(",", ":")))
        print(f"{n} sequential calls each, loopback, 1 connection\n")
        print(f"REST/JSON (HTTP/1.1): {stats(rest_ms)}")
        print(f"gRPC/protobuf (HTTP/2): {stats(grpc_ms)}")
        print(f"\npayload for order 3: JSON {jb} B (minified {compact} B), protobuf {pbb} B -> {1 - pbb / jb:.0%} smaller than served JSON")
    finally:
        for p in procs:
            p.terminate()
        for p in procs:
            p.wait(timeout=10)


if __name__ == "__main__":
    main()
