# Two-Phase Commit Coordinator

A simulated 2PC protocol: a coordinator gets `Participant` services to commit or abort a transaction atomically, with failure scenarios built in.

```bash
python demo.py     # watch the protocol, including failures
pytest             # verify behaviour
```

## Scenarios
| Scenario | Outcome |
|---|---|
| All vote yes | Everyone commits |
| One votes no | Everyone aborts |
| Participant crashes in `commit()` | Stuck `PREPARED` holding a lock (**blocking problem**) |
| Coordinator dies after prepare | All participants stuck `PREPARED`; none can decide alone |
| Coordinator restarts | `recover()` reads the write-ahead log: no decision -> presumed abort; decision logged -> re-sent |

## Why participants are stuck when the coordinator dies
After voting yes, a participant has promised to commit if told to. It cannot abort alone, because the coordinator may have told others to commit. It cannot commit alone, because another participant may have voted no. It must wait, holding locks. That is why the decision is logged durably *before* phase 2 is sent.

## 2PC vs Saga
- 2PC blocks while locks are held; Saga holds no cross-service locks.
- Saga uses compensating actions; 2PC uses rollback of uncommitted work.
- 2PC is strongly consistent; Saga is eventually consistent.
- Under failure 2PC trades availability for consistency (CP); Saga leans AP.
- 2PC suits short, strict transactions; Saga suits long-running microservice workflows.

## Limitations
In-process simulation only: no network, timeouts, or participant-side logs. A real participant would also persist its `PREPARED` state to survive its own restart. Coordinator HA (log replication plus leader election) is described but not implemented.
