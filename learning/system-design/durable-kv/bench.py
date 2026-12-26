"""What does fsync cost?   python bench.py"""
import tempfile
import time

from durablekv import DurableKV


def run(n: int, **kw) -> float:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        kv = DurableKV(d, **kw)
        t = time.perf_counter()
        for i in range(n):
            kv.set(f"k{i % 100}", i)
        dt = time.perf_counter() - t
        kv.close()
        return n / dt


if __name__ == "__main__":
    print(f"fsync on : {run(500):>10,.0f} writes/s")
    print(f"fsync off: {run(20000, fsync=False):>10,.0f} writes/s")
