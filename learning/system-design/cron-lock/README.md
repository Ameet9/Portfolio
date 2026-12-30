# CronLock

A scheduled job ("send the daily report") that runs on every replica fires N times instead of once. CronLock makes it run **once per cycle** with a Redis lock, and the tests show where that guarantee breaks.

- `CronLock(client, key, ttl)`: acquire = `SET key token NX PX ttl` (one atomic command: no gap between "is it free?" and "take it"); release = a Lua compare-and-delete (delete only if the stored token is still mine). Each lock object has its own random token.
- `simulate(...)`: N replicas as threads, each with its own client and timer, optional per-replica jitter, crashes and slow jobs, under four strategies: `none`, `lock_release` (take, run, release), `lock_ttl_only` (take, run, let the TTL cover the rest of the cycle), `window_key` (one key per cycle slot).
- `demo.py`: prints runs per cycle for every strategy (uses `REDIS_URL` if set, otherwise the bundled MiniRedis).

```
pip install -r requirements.txt
python -m pytest -q       # 19 tests (x2 with REDIS_URL)
python demo.py --cycles 12 --period 10      # the 2-minute run from the plan
REDIS_URL=redis://localhost:6379/0 python -m pytest -q    # also runs everything against a real Redis, if you have one
```

## What the tests show
| scenario | result |
|---|---|
| no lock | 3 runs every cycle (the bug) |
| lock, TTL shorter than the cycle | exactly 1 run every cycle, even with timer jitter |
| lock + **release right after the job**, jittery timers | a replica that fires after the release takes the lock again, so the job runs **twice+** in a cycle. The plan's "release when done" is only safe if replicas fire within the job's duration |
| per-cycle key (`key:<slot>`) | exactly 1 run per cycle with any jitter, and no release needed. The slot must be the *scheduled* slot, not derived from each replica's own clock (my first version did that and double-ran at boundaries) |
| lock with a huge/no TTL | runs once and then **never again** (stuck lock) |
| holder crashes | TTL frees the lock, later cycles run. But **that cycle's job is lost** (at-most-once; others saw the lock and skipped) |
| job longer than the TTL | the lock expires mid-job and the next holder **overlaps** with the still-running first one |
| old holder releases late | safe release leaves the new holder's lock alone; plain `DEL` deletes it, letting a third replica in |
| 20 threads race for one key | exactly 1 winner (15 rounds) |

## Interview answers, short
- *Why `SET NX PX` and not `EXISTS` then `SET`?* Two replicas can both see "free" between the calls; the single command removes the window.
- *Why a TTL?* A crashed holder can't unlock; the TTL is the self-healing. It must exceed the job's normal runtime and be shorter than the cycle. Too short = overlap; too long = a crash delays the next run.
- *Why check the value on release?* See the late-release row above. It must be atomic (Lua), otherwise GET-then-DEL has the same race.
- *Beyond one Redis?* Redlock (majority of independent nodes) has well-known criticisms (clock assumptions, no fencing); for correctness-critical work use a fencing token checked by the resource, or a real consensus system (etcd, ZooKeeper, a DB row). Alternatives that avoid locks: Kubernetes leader election, or a single scheduler service (a CronJob) instead of cron in every replica.

## Verified
- 19 tests pass on the bundled **MiniRedis** over real TCP with the real `redis-py` client (3 consecutive runs, ~22 s each).
- 5 mutants caught: no expiry, check-then-set (caught by the thundering-herd test, which is probabilistic), release by plain DEL, a constant token, release without owning.
- Honest limits: **no real Redis was available** (no Docker, no `redis-server` here), so nothing ran against one. MiniRedis's `EVAL` only recognises the one release script by its text; it is not Lua. Set `REDIS_URL` to run the same suite against a real instance. Timing tests use ~0.4 s cycles on a loaded Windows machine, so they could flake on a very slow runner. Replicas are threads, not separate processes or containers. Failover/replication anomalies (a lock lost when a Redis primary fails over before replicating) cannot appear with one node and are not tested.
