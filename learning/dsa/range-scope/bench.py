import random, time
from rangescope import SegmentTree, SparseTable, brute_range_min

rng = random.Random(5)
N, Q = 100_000, 10_000
a = [rng.randint(0, 10**6) for _ in range(N)]
qs = [(l, rng.randrange(l, N)) for l in (rng.randrange(N) for _ in range(Q))]

t = time.perf_counter(); st = SparseTable(a); build_st = time.perf_counter() - t
t = time.perf_counter(); seg = SegmentTree(a); build_seg = time.perf_counter() - t
def timed(f):
    t = time.perf_counter(); out = [f(l, r) for l, r in qs]; return time.perf_counter() - t, out
t_brute, o1 = timed(lambda l, r: brute_range_min(a, l, r))
t_seg, o2 = timed(seg.query)
t_st, o3 = timed(st.query)
assert o1 == o2 == o3
print(f"array of {N:,} numbers, {Q:,} random range-min queries (ranges average {sum(r-l+1 for l,r in qs)//Q:,} long)")
print(f"  brute force  : {t_brute:8.3f} s")
print(f"  segment tree : {t_seg:8.4f} s   (build {build_seg:.3f} s)")
print(f"  sparse table : {t_st:8.4f} s   (build {build_st:.3f} s, {st.cells:,} cells = {st.cells/N:.1f} per element)")
print(f"  sparse table is {t_brute/t_st:,.0f}x faster than brute force and {t_seg/t_st:.1f}x faster than the segment tree on queries")

U = 5_000
t = time.perf_counter()
for _ in range(U): seg.update(rng.randrange(N), rng.randint(0, 10**6))
t_upd = time.perf_counter() - t
t = time.perf_counter(); SparseTable(a); t_rebuild = time.perf_counter() - t
print(f"\nupdates: segment tree {t_upd/U*1e6:.1f} us each; the sparse table has no update, a full rebuild is {t_rebuild*1000:.0f} ms")
print(f"  so one rebuild costs about {t_rebuild/(t_upd/U):,.0f} segment-tree updates")
