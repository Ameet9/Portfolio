"""Three real node processes on localhost, one split-brain, detected and resolved. Stops the nodes it starts."""
import os, subprocess, sys, time
import httpx

TOKEN = "demo-cluster-token-local-only"
H = {"Authorization": f"Bearer {TOKEN}"}
PORTS = {"a": 8501, "b": 8502, "c": 8503}
env = {**os.environ, "CAUSALKV_TOKEN": TOKEN}
procs = [subprocess.Popen([sys.executable, "app.py", n, str(p)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
         for n, p in PORTS.items()]
url = lambda n: f"http://127.0.0.1:{PORTS[n]}"

def replicate(src, dst):
    dump = httpx.get(url(src) + "/replicate", headers=H).json()
    httpx.post(url(dst) + "/replicate", json=dump, headers=H).raise_for_status()

try:
    for _ in range(50):
        try:
            if all(httpx.get(url(n) + "/keys/x", headers=H).status_code in (200, 404, 422) for n in PORTS): break
        except httpx.HTTPError: time.sleep(0.2)
    print("1. two clients write the cart at the same time, on different nodes, before any replication")
    print("   node a <- cart=[milk]   clock", httpx.put(url("a") + "/keys/cart", json={"value": ["milk"]}, headers=H).json()["clock"])
    print("   node b <- cart=[eggs]   clock", httpx.put(url("b") + "/keys/cart", json={"value": ["eggs"]}, headers=H).json()["clock"])
    print("2. both writes replicate to node c")
    replicate("a", "c"); replicate("b", "c")
    got = httpx.get(url("c") + "/keys/cart", headers=H).json()
    print("   conflict detected:", got["conflict"], "| siblings:", [(v["value"], v["clock"]) for v in got["versions"]], "| context:", got["context"])
    merged = sorted({i for v in got["versions"] for i in v["value"]})
    print("3. client merges (union):", merged, "and writes back with the context it read")
    res = httpx.put(url("c") + "/keys/cart", json={"value": merged, "context": got["context"]}, headers=H).json()
    print("   new clock", res["clock"], "dominates both originals")
    final = httpx.get(url("c") + "/keys/cart", headers=H).json()
    print("   conflict now:", final["conflict"], "| value:", final["versions"][0]["value"])
    for s, d in (("c", "a"), ("c", "b")): replicate(s, d)
    print("4. after replicating back, every node agrees:",
          [httpx.get(url(n) + "/keys/cart", headers=H).json()["versions"][0]["value"] for n in PORTS])
finally:
    for p in procs:
        p.terminate()
    for p in procs:
        p.wait(10)
