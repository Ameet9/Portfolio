# PN-Counter — a conflict-free distributed counter (CRDT)

Replicas increment/decrement independently (even while partitioned) and still converge, with no coordinator and no conflict-resolution code.

- **G-Counter**: `{replica_id: count}`. A replica only raises *its own* slot. `merge` = element-wise **max**; `total` = sum.
- **PN-Counter**: two G-Counters, `P` (increments) and `N` (decrements). `value = sum(P) - sum(N)`; a decrement is an *increment of N*, so no new merge rule is needed.
- `merge` is **commutative, associative and idempotent** (so duplicate or reordered delivery is harmless) — the three properties behind *strong eventual consistency*. A test shows why naive "just add the numbers" is not idempotent.

## Run
`pip install -r requirements.txt && pytest`; `python -c "from pncounter import simulate; print(simulate(3,300,7))"`;
HTTP replica: `REPLICA_ID=a REPLICA_TOKEN=<16+ chars> uvicorn --factory app:app_from_env --port 8001` (endpoints `/increment`, `/decrement`, `/value`, `/state`, `/merge`).

## Measured
`simulate(3 replicas, 300 ops, seed 7)`: values while partitioned `[69, 65, 61]` → after one scrambled round of merges `[195, 195, 195]`, equal to the true total 195.

## Verification
- 159 tests pass: merge laws on 100 random replica triples, any-order convergence on 40 random 4-replica histories, monotonic merge (a late, older state does not roll anything back), malformed/hostile merge payloads rejected without partial application, and three FastAPI replicas merged in a scrambled order through the HTTP API.
- **A bug the law tests found:** `increment(0)` created a `{replica: 0}` slot, so two semantically equal states were not `==` (12 of 100 law cases failed). Fix: canonical form — zero slots are never stored. (The same class of bug appeared in CausalKV's clocks.)
- Mutation checks, all caught: merge by addition, by min, by overwrite; decrement mutating the wrong counter; `value` adding N; merge ignoring N; negative increments allowed; no replica-count bound.
- **Not verified:** real network behaviour — the HTTP test uses in-process `TestClient`s, not separate uvicorn processes or curl between ports; no persistence; no tests with concurrent threads on one replica.
- Limits: metadata grows with the number of replicas that ever wrote (needs pruning/epochs in real systems); a PN-Counter cannot enforce "never below zero" (that needs coordination — a bounded counter or escrow); a replica id must never be reused by two live nodes (they would overwrite each other's slot); `merge` trusts state from peers, so the endpoints require a shared token and validate shape, but a malicious replica can still inflate counts.
