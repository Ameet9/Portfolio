"""How much faster is a skip list than a plain sorted list's linear scan? And does rank scale?"""
import random
import time

from skiplist import SkipList, ZSet

rng = random.Random(1)
print("average forward steps per search (a linear scan averages n/2):")
print(f"{'n':>8} {'skip list':>10} {'linear n/2':>11} {'log2(n)':>8}")
for n in (1_000, 10_000, 100_000, 1_000_000):
    s = SkipList(rng=random.Random(n))
    keys = rng.sample(range(10 * n), n)
    for k in keys: s.insert(k)
    s.steps = 0
    for k in rng.sample(keys, 500): s.search(k)
    print(f"{n:>8} {s.steps / 500:>10.1f} {n / 2:>11.0f} {n.bit_length() - 1:>8}")
    del s, keys                                   # free the big list NOW, not inside a later timed region
import gc; gc.collect()

print("\nwall clock, n inserts + n searches, pure Python (naive = append + re-sort per insert, `in` per search):")
print(f"{'n':>7} {'naive list':>12} {'skip list':>11}")
for n in (1_000, 5_000, 20_000):
    vals = rng.sample(range(10 * n), n); probes = rng.sample(vals, n)
    t = time.perf_counter(); lst = []
    for v in vals: lst.append(v); lst.sort()
    for p in probes: p in lst
    naive = time.perf_counter() - t
    s = SkipList(); t = time.perf_counter()
    for v in vals: s.insert(v)
    for p in probes: s.search(p)
    print(f"{n:>7} {naive * 1000:>10.1f} ms {(time.perf_counter() - t) * 1000:>9.1f} ms")
    del s, lst; gc.collect()

print("\nZSet.get_rank with spans (O(log n)) vs counting along level 0 (O(n)), n=100,000:")
z = ZSet(); 
for i in range(100_000): z.add_score(f"m{i}", rng.random())
members = [f"m{rng.randrange(100_000)}" for _ in range(200)]
t = time.perf_counter()
for m in members: z.get_rank(m)
fast = time.perf_counter() - t
t = time.perf_counter()
for m in members[:20]:
    key = (z.score(m), m); n = 0
    for k in z._sl:
        if k == key: break
        n += 1
slow = (time.perf_counter() - t) * 10                          # 20 -> 200 lookups
print(f"  spans {fast * 1000:7.1f} ms for 200 lookups   level-0 walk ~{slow * 1000:8.0f} ms   (~{slow / fast:,.0f}x)")
