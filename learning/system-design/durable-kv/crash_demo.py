"""Crash the writer for real (os._exit, no cleanup, no atexit, no buffer flush), then recover.

    python crash_demo.py

A child process writes keys and hard-kills itself part way through. The parent reopens the store.
The child prints "acked N" only AFTER set() returned, so every acked write must survive.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from durablekv import DurableKV, VolatileKV

CHILD = r"""
import os, sys
from durablekv import DurableKV
kv = DurableKV(sys.argv[1], checkpoint_every=int(sys.argv[3]) or None)
for i in range(int(sys.argv[2])):
    kv.set(f"k{i}", {"n": i})
    print("acked", i, flush=True)
os._exit(1)          # hard crash: process vanishes, nothing is closed or flushed
"""


def run_child(directory: str, n: int, checkpoint_every: int = 0) -> list[int]:
    out = subprocess.run([sys.executable, "-c", CHILD, directory, str(n), str(checkpoint_every)],
                         capture_output=True, text=True, check=False)
    assert out.returncode == 1, out.stderr
    return [int(line.split()[1]) for line in out.stdout.splitlines() if line.startswith("acked")]


def main() -> None:
    print("1) baseline: a plain dict dies with the process (nothing to recover)")
    print("   survivors after crash:", len(VolatileKV().data), "keys\n")

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        acked = run_child(d, 50)
        kv = DurableKV(d)
        ok = all(kv.get(f"k{i}") == {"n": i} for i in acked)
        print(f"2) WAL: child acked {len(acked)} writes then os._exit(1)")
        print(f"   recovered {len(kv.data)} keys, replayed {kv.recovered['replayed']} log records; all acked present: {ok}\n")
        kv.close()

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        acked = run_child(d, 1050, checkpoint_every=100)
        kv = DurableKV(d)
        print(f"3) checkpoint every 100: child acked {len(acked)}")
        print(f"   recovered {len(kv.data)} keys = {kv.recovered['from_snapshot']} from snapshot + "
              f"{kv.recovered['replayed']} replayed (log is {kv.log_size()} bytes, not the full history)")
        kv.close()


if __name__ == "__main__":
    main()
