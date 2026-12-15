# Glass Box: Prometheus + Grafana for a FastAPI service

```bash
export GRAFANA_ADMIN_PASSWORD=<choose one>
docker compose up --build
./load.sh                    # ~50% 5xx on /flaky; watch http://localhost:9090/alerts
# Grafana: http://localhost:3000 (dashboard "Glass Box" is provisioned)
pytest                       # metrics unit tests, no Docker needed
```

## What is instrumented (`app/metrics.py`, written by hand)
| Metric | Type | Why this type |
|---|---|---|
| `http_requests_total{method,route,status}` | Counter | Only goes up; `rate()` gives throughput and error ratio. |
| `http_request_duration_seconds{method,route}` | Histogram | Buckets allow `histogram_quantile` p95/p99 and can be aggregated across instances (summaries cannot). |
| `http_requests_in_flight` | Gauge | Goes up and down. |

- **Label = route template** (`/orders/{order_id}`), never the raw path. Raw ids would create unbounded time series (cardinality blow-up). Unmatched paths collapse into `unmatched`.
- `/metrics` is excluded so scrapes do not count as traffic.
- Pull model: Prometheus scrapes `api:8000/metrics` every 5 s; a dead target shows as `up == 0`, which a push model cannot tell you.

## Dashboard and alert
- Requests/sec by route, p95 latency by route (`histogram_quantile(0.95, sum by (le, route) (rate(..._bucket[1m])))`), 5xx ratio.
- `HighErrorRate`: 5xx ratio > 5% for 30 s. It alerts on a **symptom** users feel, not on CPU. No Alertmanager wired; it fires in Prometheus's Alerts tab.
- p95 is an interpolation inside a bucket, so accuracy depends on bucket edges (`BUCKETS`).

## Verification
Pytest checks counter increments per template, 404 labelling, bounded label cardinality, cumulative histogram buckets with `+Inf == count`, `/metrics` not self-counted, in-flight gauge returns to 0.
**Not run in the build environment:** `docker compose up`, the Prometheus scrape, the Grafana dashboard and the alert firing (Docker was unavailable). The JSON and YAML parse, but treat the stack as untested until you run `load.sh` and see the alert go pending then firing.

## Limits
Single process (multi-worker uvicorn needs `prometheus_client` multiprocess mode); Grafana anonymous access is Viewer-only for local use; admin password comes from the environment, not the repo; no Alertmanager routing.
