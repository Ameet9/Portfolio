# Canary Deployment with Automated Rollback

Two versions of an API behind Nginx with a 90/10 weighted split. A watcher measures the canary's (v2) error rate and either **ramps it up** (10 -> 25 -> 50 -> 100%) or **rolls it back** automatically.

## Run

```bash
python simulate.py        # no Docker: weighted routing + real controller, both outcomes
python -m pytest -q       # 9 tests for the decision logic

# Full stack (needs Docker)
V2_FAIL_RATE=0.5 docker compose up -d --build    # buggy canary
python watcher.py                                # in one terminal
python load_gen.py http://localhost:8080/health 200
# Healthy canary: V2_FAIL_RATE=0 docker compose up -d --build
```

Simulation output: with a 0% failure canary it promotes 10 -> 25 -> 50 -> 100; with a 50% failure canary it rolls back after 20 canary requests (10 users hit by errors).

## Design

| Piece | Why |
|---|---|
| `CanaryController` (pure logic) | Sliding window of canary results; no I/O so it is fully unit-tested |
| `min_samples` | Do not judge 1 failure out of 2 requests; wait for evidence |
| Window cleared on each promotion | Every ramp step is judged on its own traffic |
| Rollback is sticky | Once tripped, noise cannot flip it back on without a human |
| `server ... down` instead of `weight=0` | Nginx rejects `weight=0`; `down` is the valid way to drain a server |
| `nginx -s reload` | Graceful: old workers finish in-flight requests, no dropped connections |
| `proxy_next_upstream off` | Otherwise Nginx retries a failed v2 request on v1 and hides the very errors being measured |
| Only v2 responses are evidence | v1 successes would dilute the canary error rate |

## Limits (be honest in interviews)

- Percentages are per-request, not per-user: one user may bounce between versions. Real systems use sticky/hash-based routing.
- Only error rate is watched; add p99 latency and business metrics.
- Shared database schema must be compatible with both versions (expand/contract migrations).
- Real tooling: Argo Rollouts, Flagger, AWS CodeDeploy + CloudWatch alarms.

## Interview notes

- **Blue-green vs canary:** blue-green flips 100% at once (instant rollback, full exposure); canary limits exposure at the cost of routing/monitoring complexity.
- **Auto vs manual rollback:** automate on objective SLO signals (error rate, p99); keep a human gate for ambiguous or business-impacting signals.
- **Why percentiles:** averages hide a slow tail.
- **Canary vs feature flags:** canary routes traffic between *versions* (infra); flags toggle *behaviour* for targeted users (app). They are combined in practice.
