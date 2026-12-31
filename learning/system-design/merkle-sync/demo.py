import copy, random
from merklesync import MerkleTree, diff_trees, naive_diff, repair

rng = random.Random(7)
a = {f"user:{i}": {"name": f"u{i}", "n": i} for i in range(1, 2001)}
b = copy.deepcopy(a)
changed = set(rng.sample(sorted(b), 10)); [b.__setitem__(k, {"name": "DRIFT", "n": -1}) for k in changed]
deleted = set(rng.sample(sorted(set(b) - changed), 5)); [b.pop(k) for k in deleted]
added = {f"user:{9000 + i}" for i in range(5)}; [b.__setitem__(k, {"name": "extra"}) for k in added]
for nb in (64, 256):
    d = diff_trees(MerkleTree(a, nb), MerkleTree(b, nb)); n = naive_diff(a, b)
    ok = d.changed == changed and d.missing_in_b == deleted and d.extra_in_b == added
    print(f"{nb} buckets: exact match with injected drift: {ok}; merkle: {d.meter.node_comparisons} node cmps + {d.meter.key_comparisons} key cmps"
          f" ({d.meter.buckets_opened} buckets opened); naive: {n.meter.key_comparisons} key cmps")
repair(a, b, d); print("after repair identical:", a == b)
