import time

from stackmax import brute_force, memoized, tabulated

items = [(c, c * 2 - (c % 3)) for c in range(2, 16)]  # 14 instance types
for budget in (20, 30, 40, 50):
    row = [f"budget {budget:>3}"]
    for name, fn in (("brute", brute_force), ("memo", memoized), ("table", tabulated)):
        t = time.perf_counter()
        v = fn(items, budget)
        row.append(f"{name} {1000 * (time.perf_counter() - t):9.3f} ms")
    print("  ".join(row), "=", v)
