import time
from wordweave import can_break_brute, can_break_memo, can_break_dp, can_break_trie
W = ["a", "aa", "aaa", "aaaa"]
print("worst case: 'a'*n + 'b' (no split exists)")
for n in (10, 15, 20, 24):
    s = "a" * n + "b"; row = [f"n={n:>3}"]
    for f in (can_break_brute, can_break_memo, can_break_dp, can_break_trie):
        t = time.perf_counter(); f(s, W); row.append(f"{f.__name__[10:]}={(time.perf_counter()-t)*1000:9.3f}ms")
    print("  ".join(row))
