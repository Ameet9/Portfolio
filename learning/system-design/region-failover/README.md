# RegionFailover: active-passive failover with fencing tokens

A small orchestrator that health-checks the primary region, promotes the healthiest standby after N consecutive failed probes, and hands the new primary a higher **fencing token**. The shared store rejects any write carrying an older token, so a "zombie" old primary cannot overwrite newer data after a partition. Pure Python, virtual clock, no network.

```bash
python demo.py            # same partition replayed without, then with, fencing
python -m pytest -q       # 13 tests
```

## Idea (`failover.py`)
- **Threshold, not a single probe:** one dropped health check must not fail over. The miss counter resets on any success, so flapping links do not cause a promotion (test: ten flap cycles, no failover).
- **Standby choice:** among healthy standbys, the one with the highest replication position, to lose the least data.
- **Monotonic token:** only promotion mints a token, so tokens give a total order on "who was primary when".
- **Why the orchestrator alone is not enough:** a partitioned old primary is alive but cannot receive the demote message, so it keeps believing it is primary. In the model, `believes_primary` only changes when a message can reach the region.
- **Fencing at the resource:** the store keeps the highest token seen and rejects lower ones. Safety is enforced where data lives, not by trusting the old primary to stand down.

## Demo output (measured)
| | final value of `balance` |
|---|---|
| no fencing | `100`, the zombie's stale write overwrote `250` |
| fencing | `250`, the zombie's write was rejected |

## Tests
Threshold and flapping, standby choice by replication lag, no standby means no promotion, partitioned primary keeps its belief, both split-brain outcomes, token monotonicity over repeated failovers, invalid config. **Mutation check:** removing the stale-token comparison makes 2 tests fail.

## What this does not do
- **Data loss is possible.** Replication is asynchronous, so writes acknowledged by the old primary but not yet shipped are lost on promotion (a non-zero RPO). A test pins this down instead of hiding it.
- It models one orchestrator. A real one is itself replicated, usually through a consensus store (etcd, ZooKeeper) that also issues the tokens. If the single orchestrator is partitioned from everything, it can do nothing.
- No automatic failback: returning to the original region should be a deliberate, manual step.
- Nothing here ran against a real cloud. It is a model of the logic, not a deployment.

## Interview answers
- **Why is failover without fencing unsafe?** Detecting failure is guesswork: "unreachable" does not mean "dead". Two primaries can accept writes.
- **Why a token and not just a timeout?** Clocks and pauses (GC, VM freeze) can make an old primary act after its lease expired. A number compared at the store does not depend on clocks.
- **Active-passive vs active-active:** passive is simpler (one writer) but has downtime during promotion and an RPO; active-active needs conflict resolution.
