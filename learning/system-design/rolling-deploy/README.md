# Zero-downtime rolling deploys (Kubernetes)

A small app, real manifests, and a model of the rollout rules. **This environment has no Docker, minikube or kubectl, so nothing here was applied to a cluster.** What *was* verified: the app's probe behaviour, the manifests' structure (parsed and cross-checked), and the rollout/readiness logic in a simulator. The cluster steps below are untested here; run them on your machine and record what you see.

```
pip install -r requirements.txt && pytest          # 11 tests
python rollout_sim.py
```

## Files
| | |
|---|---|
| `app.py` | `/healthz` (liveness, always 200), `/ready` (503 for the first `STARTUP_DELAY_S` = 5 s, then 200), `/version` (503 while warming, then `{"version": ...}`). `VERSION` comes from env. |
| `Dockerfile` | slim image, non-root user, pinned dependency ranges. |
| `k8s/deployment.yaml` | 4 replicas, `RollingUpdate` maxUnavailable 1 / maxSurge 1, `minReadySeconds: 3`, readiness -> `/ready`, liveness -> `/healthz` (initial delay 10 s so a slow start is never killed), pinned tag, resource requests/limits, non-root. |
| `k8s/pdb.yaml` | `minAvailable: 3` of 4. |
| `k8s/service.yaml` | selects `app: web`. |
| `k8s/deployment-v2.yaml` | same, image/VERSION v2. |
| `k8s/deployment-broken-v2.yaml` | v2 with the readiness probe **removed** (the deliberate failure). |
| `hammer.sh` | curl loop against `/version`; prints failures and a per-version count. |

## Run on a cluster (untested here)
```bash
minikube start
docker build -t rolling-demo:v1 . && minikube image load rolling-demo:v1
docker tag rolling-demo:v1 rolling-demo:v2 && minikube image load rolling-demo:v2
kubectl apply -f k8s/deployment.yaml -f k8s/service.yaml -f k8s/pdb.yaml
kubectl rollout status deploy/web
./hammer.sh "$(minikube service web --url)" 400 &      # keep this running...
kubectl apply -f k8s/deployment-v2.yaml                 # ...while rolling to v2: expect failed=0
kubectl apply -f k8s/deployment-broken-v2.yaml          # roll again with no readiness probe: expect failures
kubectl apply -f k8s/deployment-v2.yaml                 # fix it
kubectl drain <node> --ignore-daemonsets                # PDB: eviction waits instead of dropping below 3 ready
```
The version string comes from the `VERSION` env var in each manifest, so v1 and v2 are the same image under two tags. Each `kubectl apply` of a manifest whose pod template differs from the live one creates a new ReplicaSet; re-applying an identical manifest is a no-op, so follow the order above.

## Simulator result (model, 1 tick = 1 s, 5 req/s, 5 s warm-up)
```
with readiness probe   served={'v1': 64, 'v2': 261} failed=0/325  min ready=3 max pods=5
NO readiness probe     served={'v1': 50, 'v2': 255} failed=20/325 min ready=3 max pods=5
```
- With the probe, new pods get traffic only after `/ready` returns 200, so no request lands on a warming pod. Ready pods never drop below `replicas - maxUnavailable` (3) and total pods never exceed `replicas + maxSurge` (5).
- Without it, the Service routes to each new pod the moment its container starts, so requests hit pods that answer 503: 20 of 325 failed.
- The simulator is a simplification (discrete ticks, round-robin routing, no probe period or `minReadySeconds`, no kube-proxy endpoint propagation lag). It illustrates the rules; it does not prove real cluster timings.

## Why each piece
- **Liveness vs readiness**: liveness failure restarts the container (wedged process); readiness failure only removes the pod from Service endpoints (alive but cannot serve yet). Keep `/healthz` free of dependency checks, or a database blip restarts every pod at once.
- **maxSurge / maxUnavailable**: surge trades extra resources for speed; unavailable trades capacity for speed. Setting `maxUnavailable` to the replica count can take the service down on a bad rollout.
- **PDB** covers *voluntary* disruptions outside your Deployment (node drain, cluster upgrade); the rollout strategy does not. Caveat: `minAvailable: 3` of 4 with a single-node cluster can make a drain block forever, which is the intended safety, but surprising.
- **Debugging a stuck rollout**: `kubectl rollout status`, `kubectl describe pod` (events: probe failures, scheduling, image pull), `kubectl logs --previous`, `kubectl get events --sort-by=.lastTimestamp`.
