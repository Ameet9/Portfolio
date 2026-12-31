import time

from globmatch import match_memo, match_recursive, match_rolling, match_table

for n in (10, 14, 18, 22):
    s, p = "a" * n, "*a" * (n // 2) + "b"  # never matches, forces full backtracking
    row = [f"n={n:>3}"]
    for name, fn in (("recursive", match_recursive), ("memo", match_memo), ("table", match_table), ("rolling", match_rolling)):
        t = time.perf_counter()
        fn(s, p)
        row.append(f"{name} {1000 * (time.perf_counter() - t):9.3f} ms")
    print("  ".join(row))
