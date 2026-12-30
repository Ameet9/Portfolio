# GracefulShutdown: zero-downtime pod termination for a FastAPI service

On SIGTERM the service flips readiness to 503 immediately, keeps serving while routers catch up, waits (bounded) for in-flight requests, and only then closes its listener and exits.

```bash
pip install -r requirements.txt
python serve.py                    # GRACEFUL=0 python serve.py for the naive baseline
python loadtest.py                 # before/after, real processes and a real termination signal
python -m pytest -q                # 12 tests (9 unit, 3 with a real server process)
```
Env: `PORT` (8500), `SLOW_S` (3), `DRAIN_DELAY` (2), `MAX_WAIT` (10), `GRACEFUL` (1).

## What Kubernetes does, and the race
1. The pod is marked Terminating and removed from Service endpoints, and SIGTERM is sent. **These happen concurrently**, so for a moment traffic can still arrive at a pod that was told to stop.
2. After `terminationGracePeriodSeconds` (default 30 s) the process is SIGKILLed.

## Design
| Piece | Why |
|---|---|
| `/healthz/ready` returns 503 the instant shutdown starts | the router stops sending *new* traffic. `/healthz/live` stays 200, because the pod should be drained, not restarted |
| keep serving for `DRAIN_DELAY` | covers the race above |
| `InflightMiddleware` (pure ASGI) | counts a request from first byte to last, decrements in `finally`, so an exception or a client disconnect can't leave it stuck above zero |
| wait until `inflight == 0` or `MAX_WAIT` | never wait forever. Stuck requests are abandoned and the process exits with code 3 |
| `Connection: close` on responses while draining | nudges keep-alive clients to reconnect elsewhere |
| idempotent `drain()` | a repeated SIGTERM can't restart or skip steps. A second signal in `serve.py` force-exits |
| handler in `serve.py` replaces uvicorn's | uvicorn's default closes the listener immediately and keeps readiness green, so it never does the flip-and-wait steps |

## Measured (`loadtest.py`: real processes, traffic every 40 ms, 1 s per request, SIGTERM at t=2.5 s, a simulated LB polling readiness every 100 ms)
| mode | requests routed | OK | **dropped** |
|---|---|---|---|
| naive (exit at once) | 69 | 33 | **36** |
| graceful, 0.5 s delay | 60 | 60 | **0** |
| graceful, no delay | 56 | 56 | 0 |

The naive server cuts every request that is in flight. The graceful one completes them all, and the LB's "not ready" check sends later traffic elsewhere.

## Honest findings
- **The drain delay showed no benefit in my simulation.** With no delay, drops were 0 too (both with steady traffic and on a quiet pod where requests take 20 ms). The drain keeps serving until in-flight reaches zero, and my LB notices in 100 ms. The delay is meant to cover the real endpoint-propagation lag in a cluster (seconds). I did not measure that and can't claim the number from here.
- **One bug found by the tests:** after `MAX_WAIT` expires uvicorn cancels the stuck task but then hangs waiting for the connection to close, even with `force_exit`. The process now exits immediately with code 3 after giving up. That's what a SIGKILL would do anyway.
- **Windows:** `os.kill(SIGTERM)` is a hard kill there and can't be caught, so the tests and load test send `CTRL_BREAK_EVENT` (bound to the same handler via `SIGBREAK`). On Linux and macOS, and in Kubernetes, it is a plain SIGTERM. I did not run this on Linux.

## Tests
- State machine on a fake clock: readiness flips first and the service keeps serving during the delay, waits for in-flight, gives up after `max_wait` (bounded), is idempotent, and `begin()` schedules exactly one drain.
- Middleware: concurrent requests are counted and return to 0, the counter is decremented when the handler raises, and non-HTTP scopes are ignored.
- Endpoints: readiness vs liveness while draining.
- Real process: the graceful server finishes the in-flight request and exits 0 (readiness 503 while still answering), the naive server drops it, and a stuck request is abandoned after `max_wait` with exit code 3.

## Interview answers
- Why not just raise `terminationGracePeriodSeconds`? It only gives the pod more time to drop requests, and it slows every deploy.
- Readiness vs liveness: readiness is "send me traffic?", liveness is "restart me?". A draining pod must fail the first and pass the second.
- Add `preStop: sleep` in Kubernetes to get the same pause without code changes, and a rolling update with `maxUnavailable: 0`.

## Limits
- `DRAIN_DELAY` is a fixed sleep. A real setup should size it to the endpoint-propagation time of the cluster.
- WebSockets and long-lived streams are not drained, only HTTP requests. They'd need their own close handshake.
- No Docker or Kubernetes was used, only a simulated load balancer.
