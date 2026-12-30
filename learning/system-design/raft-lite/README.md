# RaftLite — leader election and log replication, simulated

The core of Raft in ~250 lines of Python on a **deterministic simulated network** (seeded latency, drops, crashes,
partitions). Time is an integer you advance, so a failure found once is reproducible forever.

## What is implemented
Terms · randomised election timeouts (150–300 ms) · heartbeats (25 ms) · RequestVote with the **log up-to-date check** ·
AppendEntries with the consistency check, conflict truncation and back-off · commit by majority **of current-term entries only** (§5.4.2) ·
apply to a state machine · crash/restart keeping term, vote and log.

**Not implemented:** disk persistence, membership change, snapshots/compaction, client dedup, linearizable reads, real networking.

## Demo (`python demo.py`, seed 7, 5 nodes — real output)
```
t=  187ms  leader elected: node 1, term 1
t=  217ms  3 commands committed on all nodes
t=  217ms  >>> killing leader 1
t=  383ms  new leader: node 0, term 2  (failover took 166 ms)
t=  411ms  new command committed by remaining 4 nodes
t=  437ms  old leader 1 rejoined as follower; its applied log has all 4 commands
safety: {1: [1], 2: [0]}   # one leader per term
```
(Milliseconds are simulated, not wall-clock.)

## Safety checks used by the tests
Election safety (≤ 1 leader per term) · state-machine safety (applied logs are prefixes of each other) · log matching ·
leader completeness · minority partition cannot commit, and its uncommitted entry is overwritten after healing ·
10 seeded random crash/restart/partition/drop fuzz runs assert all of the above after every step.

## Verification
- 42 tests pass (`pytest`).
- Mutation checks, each caught: skipping the log up-to-date check (3 fail), committing old-term entries by counting replicas (1), no conflict truncation (2), voting twice per term (5), too-small majority (13), ignoring newer terms (30).
- Limits: the fuzzer is small (10 seeds × 60 events) and checks the properties above, not full linearizability; it is not a substitute for TLA+/Jepsen.
