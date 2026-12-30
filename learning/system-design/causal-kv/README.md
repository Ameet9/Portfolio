# CausalKV: vector clocks for conflict detection

A tiny Dynamo-style key-value store. Every write carries a **vector clock** (`{node: counter}`), so a replica can tell whether one write *happened after* another or whether the two are truly **concurrent**. Concurrent writes are kept as **siblings** instead of one silently overwriting the other, and the client resolves them with an application-level merge (union of shopping-cart items).

```bash
pip install -r requirements.txt
python demo.py            # 3 real node processes on localhost, one split-brain, detected and resolved
python -m pytest -q       # 27 tests
```

## Idea (`causalkv.py`, `app.py`)
- **Compare** two clocks (missing entries count as 0): `BEFORE`, `AFTER`, `EQUAL`, or `CONCURRENT` (each has a counter the other lacks).
- **Put** = the clock the client got from its last read (`context`) with this node's own counter bumped past anything the node has ever stored. A write whose clock dominates existing versions replaces them; a concurrent one is added as a sibling.
- **Get** returns every sibling and a `context` (the merge of their clocks). Writing back with that context produces a clock that dominates all of them, which collapses the siblings.
- **Replication** merges versions with `reduce_versions`: drop anything strictly dominated, deduplicate. A property test checks it is idempotent, commutative and associative, which is why replicas converge whatever order messages arrive in.
- **Why not timestamps:** wall clocks drift, and even synchronised ones cannot say whether one write *depended on* the other. A test shows last-write-wins keeping one cart item where siblings keep both.

## Verified
- **27 tests:** clock algebra (antisymmetry on 2,000 random pairs, merge is the least upper bound), sequential writes collapse, the Dynamo cart scenario end to end, resolution propagating and replicas converging, algebra properties, **150 random multi-node histories checked against an oracle** (after full sync every replica holds exactly the versions that were never causally overwritten), input limits, sibling-explosion bound, HTTP end to end, 401 on every endpoint without a valid token.
- **Mutation checks, each caught:** dropping concurrent siblings (LWW-like), not bumping the node's own counter past stored values, and comparison that never reports `CONCURRENT`.
- **`demo.py` with real processes:** it starts three uvicorn nodes, writes `[milk]` to a and `[eggs]` to b before any replication, replicates both to c, and c reports `conflict: True` with both siblings and context `{a:1, b:1}`. After the union write the clock is `{a:1, b:1, c:1}`, the conflict is gone, and after replicating back all three nodes hold `['eggs', 'milk']`.
- **Bug found by the property test:** two versions with *equal* clocks but different values eliminated each other (both dropped), and `{a:1, c:0}` was not treated as `{a:1}`. Fixed by canonicalising clocks and breaking ties deterministically.

## Known limitation, pinned by a test
Per-node vector clocks cannot tell two clients apart when both write through the **same** node with the same stale context: the node issues `a:2` then `a:3`, the later one dominates, and the first write is silently lost even though the second client never saw it. This is a real weakness of the textbook design; Riak addressed it with **dotted version vectors** (and per-client ids). `test_KNOWN_LIMITATION_same_coordinator_concurrent_writes_are_falsely_ordered` documents the behaviour rather than hiding it. Conflicts are only detected here when the writes go through different coordinators.

## Other limits
- Clock growth is bounded only by a 32-entry cap and rejecting oversized input; real systems prune old entries, trading precision for memory. I did not implement pruning.
- Replication is a manual dump-and-merge between nodes (anti-entropy), with no gossip, hinted handoff, quorum reads or writes, and no persistence. Data is in memory.
- One shared cluster token authenticates every call; there is no per-node identity or TLS.

## Interview answers
- **Why not timestamps?** Drift, and no notion of causality.
- **Concurrent clocks?** Neither dominates: each saw something the other did not.
- **Downside of vector clocks?** One entry per writer; growth, plus the same-coordinator blind spot above.
- **LWW vs siblings?** LWW when losing a concurrent write is acceptable; siblings when every write matters (carts, documents).
- **CRDTs?** They make the merge automatic and well-defined (grow-only set, counters); vector clocks only *detect* the conflict.
