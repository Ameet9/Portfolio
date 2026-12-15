# FlagForge: a mini feature-flag service

Turn features on or off, or roll them out to a percentage of users, without redeploying.

```bash
pip install -r requirements.txt
python -m pytest -q                                   # 29 tests
python loadtest.py                                    # distribution + cache cost
export FLAGFORGE_ADMIN_TOKEN=<at least 16 random chars>
uvicorn --factory app:create_app                      # refuses to start without the token
```

## Two planes
| | Endpoints | Properties |
|---|---|---|
| **Data plane** (hot) | `GET /evaluate/{flag}?user_id=` | public, read-only, served from a TTL cache, pure evaluation |
| **Control plane** (cold) | `POST/GET/PATCH /flags`, `POST /flags/{k}/kill`, `/revive` | requires `X-Admin-Token` (constant-time compare); the server **refuses to start** if the token is missing or under 16 chars |

Evaluation order (`evaluator.py`, pure function, no I/O): **killed -> missing/disabled -> allowlist -> percentage bucket**. The kill switch beats even the allowlist; the allowlist beats a 0% rollout. The response includes a `reason` so "why did I get this?" is answerable.

## Why hashing instead of `random()`
`bucket = sha256("flag:user")[:8] mod 100`; the user is in if `bucket < rollout_percentage`. Same user, same flag, same answer, every time, on every server, with no stored state.
- **Monotonic**: raising 30% to 40% only adds users, never flips anyone off (tested for 0/10/30/31/60/100).
- **Independent across flags**: the key is part of the hash, so two 30% flags overlap ~9% of users, not 30% (tested: 9.0% +/- 1%). Without the salt, the same people would be every experiment's guinea pigs.
- The `:` separator avoids `("1","23")` and `("12","3")` hashing the same string, a small flaw in the "user_id + flag_key" concatenation the brief suggests.

## Measured (`loadtest.py`)
```
1000 evaluations, 50 users: every user got one consistent answer: True; 16/50 users on (32%)
10,000 distinct users: 29.9% enabled (target 30.0%, one standard deviation = 0.5%)
cache ttl=60s: 300 HTTP evaluations ->   1 database reads;  100,000 direct evaluations:   3.0 us each
cache ttl= 0s: 300 HTTP evaluations -> 300 database reads;  100,000 direct evaluations:  15.8 us each, 100000 database reads
```
The plan's 50-user test only proves *consistency*; 50 people can't validate 30% (the standard deviation is 6.5 points), so the percentage is checked with 10,000 users. The 3.0 vs 15.8 us gap is against **in-memory SQLite**; a networked database would widen it by orders of magnitude. (I first timed through the test client, which costs ~5 ms per request and swamped everything, so latency is measured on the evaluation function alone, and the database-read counts, which are exact, come from the HTTP path.)

## Caching decisions
- TTL 5 s default. **Misses are cached too**, so a flood of unknown keys cannot become a flood of DB reads; creating a flag invalidates its cached "not found".
- **Stale-if-error**: if the database fails, the last known value keeps being served; a never-seen key with the store down evaluates to `false` (the safe default, and tested).
- Bounded at 10,000 entries (simple oldest-first eviction).

## Kill switch: what it does and does not do
`POST /flags/{k}/kill` writes to the DB and invalidates this process's cache entry, so the **next request to this instance** sees `killed` even with a 60 s TTL (tested). **With several app instances, the others still serve their cached copy until their own TTL expires**: bounded staleness (<= TTL), not instant. Making it instant across a fleet needs a push channel (Redis pub/sub, Kafka, SSE) that tells each instance to invalidate; that is not built here. A short TTL (1-5 s) is the poor man's version.

## Security
Admin endpoints are authenticated (the brief had none). Keys and user ids are pattern-validated, allowlists capped at 10,000 entries, all SQL is parameterized (column names for updates come from a fixed dict), unknown JSON fields are rejected. A single shared admin token has no per-user audit trail, no rotation, and no rate limiting, so it is not a substitute for real authn/authz. `/evaluate` is deliberately public; anyone can ask whether a flag is on for any user id, which leaks flag names that exist (a not_found vs disabled distinction is visible via `reason`).

## Limits
SQLite and one process; no audit log of who changed what; no segments or attribute targeting (only user id); no flag deletion or archival (flag debt is real: delete flags once a rollout is complete); the allowlist is loaded wholesale with the flag.
