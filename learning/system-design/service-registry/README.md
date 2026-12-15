# Mini Service Registry (Consul-lite)

Services **register** once, **heartbeat** to prove they are alive, and a **client discovers** live instances and round-robins across them. Instances that stop heartbeating disappear after a TTL.

```
worker ──POST /register──────────►┐
worker ──POST /heartbeat/{id}─────►│ registry (in-memory dict + TTL, asyncio sweeper)
client ──GET  /discover/{service}─►┘            │
   └── round-robin over the returned instances ◄┘ then calls the workers directly (client-side discovery)
```

| File | Role |
|---|---|
| `registry.py` | Core: `services[name][id]`, `index[id]`, TTL, `register/heartbeat/deregister/discover/sweep`. Injectable clock, no web code |
| `app.py` | FastAPI endpoints + background `sweeper` task; strict input validation (name/host patterns, port range, no extra fields) |
| `client.py` | `DiscoveryClient`: cached discovery, round-robin, skip-and-evict on failure, last-known-list fallback if the registry is down |
| `worker.py` | Dummy service: `/hello`, registers on startup, heartbeat thread, **re-registers on 404**, deregisters on clean shutdown |
| `demo.py` | Starts real processes (registry + 3 workers) and hard-kills one |

```bash
pip install -r requirements.txt
python -m pytest -q        # 15 tests
python demo.py             # ~15 s
```

## Measured (real processes, `demo.py`, TTL 6 s, heartbeat 1 s)
```
3 workers registered. 9 client calls: {9001: 3, 9002: 3, 9003: 3}
killed worker :9002 (hard kill)
  t= 5.1s  /discover -> [9001, 9002, 9003]
  t= 6.1s  /discover -> [9001, 9003]
9 more client calls: {9001: 4, 9003: 5}
```
Detection time is bounded by TTL (+ at most one sweep interval for memory reclamation; lookups never return an expired instance because `discover` checks the TTL itself).

## Design decisions and where I deviated from the brief
- **Reads do check expiry.** The brief proposes a sweeper *instead of* checking on read. Here both exist: the sweeper reclaims memory and purges services nobody queries (tested), but `discover` also filters expired entries so correctness never depends on the sweeper's schedule. The cost is O(instances of one service) per lookup.
- **Heartbeat for an unknown/expired id returns 404**, and the worker re-registers. That is what lets the system survive a registry restart with an empty memory.
- **Registration is idempotent** per `instance_id`; an id cannot be moved between services (409).
- **Client degrades gracefully**: registry unreachable → keep using the last-known list; nothing cached → `NoInstances`. A failed instance is tried past within the same call and evicted locally until the next refresh.

## Trade-offs and honest limits
- **Single registry = single point of failure and no persistence.** Production runs several replicas (Consul: Raft consensus; Eureka: peer replication with eventual consistency) and clients cache.
- **TTL vs false positives.** A congested network can delay heartbeats and get a healthy instance removed. Mitigations not built here: TTL of several heartbeat intervals (here 6 intervals), or N consecutive misses like Kubernetes `failureThreshold`.
- **Liveness is not readiness.** A heartbeat says the process runs, not that it can serve. Real registries add health checks (HTTP/TCP) per instance.
- **Round-robin is blind to load** (no weights, no least-connections) and the rotation index is per client, so many clients rotate independently.
- No auth on register/deregister: anyone who can reach the registry can add or remove instances. Needs mTLS or tokens before real use.
- Pull-based discovery means clients see changes up to `refresh_interval` late. Watches/long-polling or push (Consul blocking queries, Eureka delta fetch) shrink that window.

## Client-side vs server-side discovery
Built: *client-side* (client asks the registry and chooses, like Eureka): no extra network hop, but every client embeds LB logic. *Server-side* (ELB, Kubernetes Service/kube-proxy): clients stay dumb, you pay a hop and the LB is critical infrastructure.
