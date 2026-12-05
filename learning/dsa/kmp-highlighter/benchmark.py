import time

from kmp import kmp_search, naive_search

text, pat = "a" * 20_000 + "b", "a" * 2_000 + "b"
for name, fn in [("naive", naive_search), ("kmp", kmp_search), ("str.find", lambda t, p: t.find(p))]:
    t0 = time.perf_counter()
    fn(text, pat)
    print(f"{name:9}{(time.perf_counter() - t0) * 1000:9.2f} ms")
