"""Fire N concurrent requests for the same cold key and report how many hit the 'database'.

python loadtest.py [base_url] [n]
Run once with protection off (stampede), then on.
"""
import sys
import threading

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
N = int(sys.argv[2]) if len(sys.argv) > 2 else 20


def run(protect: bool, key: int) -> int:
    httpx.delete(f"{BASE}/products/{key}/cache")
    httpx.post(f"{BASE}/stats/reset")
    threads = [threading.Thread(target=lambda: httpx.get(f"{BASE}/products/{key}", params={"protect": protect}, timeout=30)) for _ in range(N)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return httpx.get(f"{BASE}/stats").json()["db_calls"]


if __name__ == "__main__":
    print(f"{N} concurrent requests, one cold key")
    print(f"protection OFF: db calls = {run(False, 1)}")
    print(f"protection ON : db calls = {run(True, 2)}")
