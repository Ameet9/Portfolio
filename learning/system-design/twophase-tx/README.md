# TwoPhaseTx: a Two-Phase Commit coordinator with bank-account participants

A coordinator and three accounts (alice, bob, fees) must all agree before a transfer takes effect. Crashes can be injected on either side, and both sides recover from their logs.

```bash
python demo.py                 # the four stories below
python -m pytest -q            # 16 tests, including a 300-round chaos test
```
This is separate from `../two-phase-commit`, an earlier, simpler simulation. This one adds balances, participant logs, timeouts and participant-side recovery.

## Protocol (`twophasetx.py`)
| Phase | Coordinator | Participant |
|---|---|---|
| 1 PREPARE | asks each: "can you apply this delta?" | validates (type, funds, no other in-flight tx), **logs `PREPARED`**, takes a lock, then votes YES. A NO writes nothing. |
| decision | all YES gives COMMIT. Any NO or timeout (`Unreachable`) gives ABORT. It **logs the decision before telling anyone**: this is the commit point. | |
| 2 COMMIT/ABORT | sends the decision. A participant that is down stays on a pending list and is retried. | applies or discards the reservation, logs the outcome, releases the lock. Repeats are no-ops. |
| recovery | restart re-sends every logged decision (idempotent). | restart re-takes locks for `PREPARED` entries with no outcome, then asks the coordinator "what did you decide for tx?" |

- **Durable vs volatile:** `balance` and the logs are durable. Locks and pending lists are volatile.
- **Presumed abort:** if the coordinator has no COMMIT logged for a tx and is not running it, it answers ABORT. That is safe because it will never commit it now.

## The four stories (`demo.py`, real output)
1. **Happy path:** alice -> bob 30 with a fee of 2 gives 68 / 80 / 2, and money is conserved.
2. **Insufficient funds:** one NO aborts everyone, so nothing changes.
3. **Participant crashes after voting YES:** on restart it finds `PREPARED` in its log, asks the coordinator, learns COMMIT and applies it.
4. **The blocking problem:** the coordinator dies after logging COMMIT and bob dies too. When bob restarts, with the coordinator still down, bob is **in doubt**. It can't commit, because it may have been told to abort. It can't abort, because the coordinator may have decided COMMIT. A new payment to bob is refused (his account is locked), until the coordinator returns.

## Tests
- Functional: happy path, a NO vote, the log-before-vote order, locking, idempotency, unreachable participants and input validation.
- Recovery: participant recovery (commit and presumed abort), coordinator crash before the decision, and decision re-delivery.
- The blocking demonstration: the participant stays in doubt while the coordinator is down.
- **Chaos, 300 rounds:** random participant and coordinator crashes, injected during 8 transfers each, then everything is healed. It asserts money is conserved, no balance is negative, no lock survives full recovery, and no transaction is committed on one node and aborted on another.
- Mutation check: not re-taking locks on restart failed 2 tests, and answering COMMIT instead of presumed abort failed 2 tests.

## 2PC vs Saga
| | 2PC | Saga |
|---|---|---|
| Consistency | atomic, strongly consistent | eventually consistent, with intermediate states visible |
| Failure | **blocks** while participants hold locks and the coordinator is down | never blocks, and undoes progress with **compensating actions** |
| Cost | locks held across services, latency of two round trips | needs a compensation for every step, and steps must be idempotent |
| Pick when | a short, strict transaction across a few trusted participants (money movement inside one organisation's databases) | a long workflow over services that can't share locks (order, payment, shipping) |

How production systems soften the blocking: 3PC adds a pre-commit phase (but assumes bounded delays), a replicated coordinator (Raft/Paxos) lets a new leader finish the decision, or the workload moves to a Saga.

## Limits
- In-process simulation. There are no real network failures, only `Unreachable`, no real timeouts, and no concurrency between transactions.
- "Durable" means a Python list that survives the simulated crash. There is no fsync (see `../durable-kv` for that).
- One in-flight transaction per account, as a simple lock. There is no lock queue or deadlock handling.
- The coordinator's log grows forever, with no truncation or garbage collection.
- Coordinator election and replication are described but not built. After a coordinator crash, in-doubt participants wait until it returns.
