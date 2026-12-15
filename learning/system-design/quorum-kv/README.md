# QuorumKV: Dynamo-style tunable consistency

Five in-memory nodes, a replication factor **N**, and per-operation quorums **W** (write acks needed) and **R** (replies needed). Tune them and watch consistency, availability and latency trade off.

```bash
python -m pytest -q          # 19 tests
python experiments.py        # the tables below (output saved in experiments_output.txt)
```

## How it works (`quorumkv.py`)
- **Virtual time, not `time.sleep`.** The brief suggests sleeping to simulate latency. I model each node's latency (5 ms + exponential jitter; node 4 sits in a slow rack: 25 ms + jitter) as *scheduled arrival times* instead. A write is acknowledged when the W-th replica has applied it, and the other N-W replicas apply it later at their own arrival time. A read in that gap can hit a replica that hasn't got the write yet, which is where stale reads come from. This makes staleness exact and repeatable (seeded), and a 3,000-operation experiment runs in milliseconds.
- **Placement:** replicas for a key are the node at `sha256(key) % nodes` and the next N-1 clockwise (wrapping).
- **Write:** timestamp, send to all N, succeed at the W-th ack, the rest land in the background. **Read:** ask all N, take the first R replies, return the highest timestamp (last-write-wins).
- **Fails loudly:** fewer than W (or R) live replicas raises `QuorumNotReached` with the numbers.
- Optional **read repair**: a read pushes the newest value to the stale replicas it saw.

## Experiments (3,000 ops, read issued right after the write is acknowledged; times in simulated ms)
```
config                   W+R>N   write p50/p99    read p50/p99  stale reads
(a) strong   N5 W3 R3     yes     7.8/14.3        7.9/14.3           0.0%
(b) eventual N5 W1 R1      NO     5.5/8.5         5.5/8.5           11.1%
(c) balanced N3 W2 R2     yes     8.0/19.9        7.9/19.5           0.0%
    all-in   N5 W5 R1     yes    31.9/70.9        5.5/8.5            0.0%
    all-in   N5 W1 R5     yes     5.5/8.5        31.8/75.1           0.0%
```
**Availability** (share of operations that succeeded as nodes die; reads counted among successful writes):
```
config           0 dead        1 dead        2 dead        3 dead
W3 R3        w 100% r 100% w 100% r 100% w 100% r 100% w   0% r   0%
W1 R1        w 100% r 100% w 100% r 100% w 100% r 100% w 100% r 100%
W5 R1        w 100% r 100% w   0% r   0% w   0% r   0% w   0% r   0%
W2 R2 (N3)   w 100% r 100% w 100% r 100% w  62% r 100% w  41% r 100%
```
**The stale window for N5 W1 R1** (delay between write and read): 0 ms 11.1% -> 2 ms 6.0% -> 5 ms 2.0% -> 10 ms 0.3% -> 20 ms 0.0%. That is "eventual" made visible.

What to notice: W+R>N costs latency only when it forces you to wait for a *slow* replica (W5 pushes write p99 to 71 ms because node 4 is slow; W3R3 on N5 mostly dodges it). The 11.1% / 6.0% figures depend on my latency model, so read the *shape* (and the zero in every W+R>N row), not the exact percentages. With N=3, W=2 and two nodes dead, 38% of writes fail: only keys whose replica set happens to avoid the dead nodes still work.

## What the tests prove
- **W+R>N is never stale**, checked for every (N, W, R) with N from 1 to 5, four seeds each, 400 writes + immediate reads per run, and again with nodes dead (every operation that *succeeded* was fresh).
- **W+R<=N does return stale reads** (N5 W1 R1 and N5 W2 R2 both did), and the **stale window closes** as the gap grows (monotone to zero).
- Last-write-wins keeps the highest timestamp whatever the arrival order. **A clock-skewed coordinator makes LWW silently drop a genuinely newer, acknowledged write** (test: stamped 500 ms behind, still loses to the older write).
- **A failed write can become visible later.** The brief says to "reject a write rather than risk inconsistency", but in this design (and real Dynamo) the live replicas already received it, so `QuorumNotReached` means "not acknowledged", not "did not happen". A test revives the nodes and reads the "failed" value back. Real systems either accept that (idempotent retries) or use a coordinator that checks liveness before sending.
- Replica sets are N distinct, consecutive, wrapping nodes; read repair converges all replicas; parameters are validated; time can't go backwards.

## When would I pick which?
- **W = N, R = 1** (reads are cheap and always fresh, writes need everyone): read-heavy data that rarely changes, such as config or a product catalog. A single dead node blocks writes (W5R1 above).
- **W = 1, R = N** (cheap writes, expensive reads): write-heavy, rarely read, such as audit or log capture. Reads fail if any replica is down.
- **W = R = majority (N=3: 2/2, N=5: 3/3)**: the default for anything you can't afford to read stale, such as account state or inventory counts. Tolerates floor((N-1)/2) failures, and as measured above it keeps latency close to the fast replicas.
- **W = 1, R = 1**: counters and "good-enough" data where being a few milliseconds behind doesn't matter, such as view counts, "last seen", recommendations. Highest availability: it served 100% with three of five nodes dead.
- **Banking-ledger style correctness** needs more than quorums: per-key serialization, compare-and-set, or a single-leader/consensus store (Raft, Spanner). Quorum math gives you *recency*, not isolation: two concurrent read-modify-write cycles will still lose an update.

## Limits (what is not modelled)
No vector clocks or conflict siblings (LWW only), no hinted handoff or sloppy quorums, no anti-entropy/Merkle-tree repair, no membership changes or consistent-hash rebalancing (placement is `hash % nodes`, so changing the node count reshuffles keys), no network partitions or message loss (only dead nodes), no timeouts: a dead replica simply never answers. Writes from several coordinators are not simulated beyond the clock-skew parameter. One client, sequential operations, so "concurrent" behaviour comes only from replication lag.
