# QueueScale

An HPA-style **autoscaler driven by queue depth**: more backlog → more workers, drained → fewer, without flapping.

```
desired = ceil(queue_depth / msgs_per_replica)     (Kubernetes HPA: ceil(current * metric / target))
```
Guard rails (`Policy`): hard `min`/`max`; a **tolerance band** (no action within ±10% of target); a **scale-up step cap** per tick; a **scale-down stabilization window** (shrink only to the *highest* recommendation seen in the last N seconds, like HPA); never act on a metric you couldn't read.

- `Autoscaler.decide(depth, current, now)`: pure decision logic with an injectable clock.
- `Controller.tick()`: read depth → decide → scale only on change. If Redis is unreachable it **keeps the current size** (it does not assume an empty queue and shrink to the minimum); a failing scaler is counted and retried next tick.
- `RedisListDepth` (`LLEN`), `KubectlScaler` (`kubectl scale deployment/NAME --replicas=N -n NS`, run as an **argument list, never through a shell**, with the deployment/namespace validated against Kubernetes' naming rules; dry-run by default).
- `simulate()` + `demo.py`: a 1-second-step simulation with a **worker start-up delay** (boot/image pull), comparing static pools with the autoscaler.
- `worker.py`, `run.py`, `k8s/worker.yaml` (Deployment with resource limits and non-root security context, plus a ServiceAccount/Role that may scale *only* `deployments/scale` of `worker`).

```
python -m pytest -q    # 35 tests, no Redis or Kubernetes needed
python demo.py
```

## Simulation result (burst of 400 msg/s for 120 s on a 20 msg/s base; one worker drains 25 msg/s; 600 s; 10 s worker start-up)
| strategy | max backlog | max wait | worker-seconds | peak workers | scale changes | left at end |
|---|---|---|---|---|---|---|
| static 2 | 40,200 | 804 s | 1,200 | 2 | 0 | 27,600 (never recovers) |
| static 20 | 0 | 0 s | 12,000 | 20 | 0 | 0 |
| autoscaled 1..20 | 6,075 | 138 s | 3,235 | 20 | 10 | 0 |

Autoscaling used about 27% of the worker-seconds of peak provisioning and fully drained the queue, but it is **reactive**: the backlog still reached 6,075 while workers booted and the step cap limited how fast it grew. Pre-scaling on a schedule, a larger step, or a lower `msgs_per_replica` trade cost for latency.

## Verified
- 35 tests pass: formula and clamps, step cap, min/max, tolerance band and its edge at 0 replicas, scale-down window semantics, an alternating-load flapping test (≤ 4 changes in 120 ticks), controller behaviour with fakes (no change = no call, Redis down = no action, scaler failure survives), `LLEN` adapter with a fake, kubectl command construction (list args, name validation including injection attempts, dry run vs real mode, failure leaves state unchanged), and simulation properties.
- 10 mutants run: all caught (floor instead of ceil, no step cap, scale down to the *minimum* of the window, window never expiring, no tolerance, unreachable queue treated as empty, no name validation, kubectl never invoked). One survived at first: the tolerance band trapped a pool at **0 replicas** with a backlog exactly at the target; I added a test and fixed the mutant gap.
- `k8s/worker.yaml` parses as YAML (4 documents).

## NOT verified (be careful before trusting it)
- **No Minikube, kubectl, Docker or Redis was available.** `run.py`, `worker.py`, `KubectlScaler` in real mode and the manifest were never executed against a cluster or a real Redis list; the manifest was only YAML-parsed, not `kubectl apply --dry-run`'d, and no worker image/Dockerfile is provided.
- The simulation is my model (constant per-worker rate, fixed start-up delay), not a measurement of Kubernetes.
- Production alternatives: KEDA (scales on Redis list length natively, including to zero), or HPA with an external metric. This project exists to show the logic those tools implement.
- A queue-depth autoscaler assumes jobs are roughly equal in cost and idempotent (a scale-down can interrupt a job if the worker doesn't handle SIGTERM).
