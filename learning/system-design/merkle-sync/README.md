# MerkleSync — anti-entropy replica reconciliation with a Merkle tree

Two replicas (2 000 keys) drift: 10 values changed, 5 keys deleted, 5 extra keys. Instead of comparing every key, build a Merkle tree over hash **buckets** and descend only into subtrees whose hashes differ.

* Keys → bucket via `md5(key) % n_buckets` (power of two → perfect binary tree). Not Python's `hash()` (salted per process: two replicas would disagree).
* Bucket hash = SHA-256 over sorted, **length-prefixed** `key,value` records (canonical JSON values). Without length prefixes `{"a2":1}` and `{"a":21}` hash the same — there is a test for it.
* `diff_trees` returns `changed / missing_in_b / extra_in_b` plus a `Meter` (node comparisons, key comparisons, buckets opened). `naive_diff` is the oracle. `repair(a, b, diff)` makes B equal to A (A wins; real systems use timestamps/vector clocks).

## Measured (`python demo.py`, seed 7, 2 000 keys, 20 differences)
| buckets | exact match with injected drift | Merkle work | naive |
|---|---|---|---|
| 64 | yes | 75 node + 513 key comparisons (16 buckets opened) | 4 000 key comparisons |
| 256 | yes | 151 node + 161 key comparisons (19 buckets opened) | 4 000 |

So the saving is real (~7× at 64 buckets, ~13× at 256) but **not** the "20–30 comparisons" the plan guessed: 20 scattered differences open ~16–19 different buckets, and each opened bucket costs a scan of its ~31 (64 buckets) or ~8 (256 buckets) keys. More buckets → fewer key comparisons, more node comparisons — the trade-off in the interview question about 10 M keys.

**What the counters hide:** building both trees hashes every key once (O(n) CPU on each replica, no network). The win in a real system is *network*: you exchange a few hashes and then only the differing buckets' keys; real systems also keep the tree up to date incrementally instead of rebuilding. Here both trees live in one process, so I measured comparisons, not bytes or latency.

## Verification
39 pytest tests: equal roots cost 1 comparison, insertion/dict-order independence, single change found, classification, encoding ambiguity, empty replicas, bucket validation, tree shape, work ∝ differences (one root-to-leaf path), 25 random seeds vs the naive oracle with repair convergence. 14 hand-made mutants: 13 caught at first; the survivor (dropping the length prefix) was caught after fixing my first, too-weak ambiguity test (it used string values, whose JSON quotes happened to disambiguate). Not verified: collision behaviour (SHA-256 assumed), concurrent writes during a sync, trees with millions of keys.
