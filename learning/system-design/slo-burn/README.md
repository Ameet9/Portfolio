# SLO burn — multi-window burn-rate alerter

`slo.py` turns a request log into an error-budget burn rate (`error_rate / (1 - slo)`) over any window and evaluates three rules: fast burn (1 h and 5 min both above 14.4x -> page), slow burn (6 h and 30 min above 6x -> page), leak (72 h and 6 h above 1x -> ticket). Requiring both a long and a short window means an alert fires for a sustained burn and resets quickly once it stops. `app.py` exposes `GET /slo-status` (FastAPI, injectable clock and log).

## Verified
`python -m pytest -q` - 20 tests: burn arithmetic, empty windows, strict `>` thresholds (SLO 0.75 with burn exactly 2.0 is not over 2.0), both-windows requirement, a 3-minute total outage pages (burn about 50x) while a 30 s blip (about 8x) does not, a slow steady leak raises a ticket only, the 30-day budget period, and the HTTP endpoint. Mutation check: 27 core mutants all caught (2 candidate mutants could not be applied mechanically) and 5 app mutants all caught after I added the boundary and 30-day tests.

## NOT verified
- Fed synthetic logs; no Prometheus, no real alert delivery, no on-call paging.
- Thresholds (14.4 / 6 / 1) follow the commonly published multi-window recipe for a 30-day SLO; I did not tune them against real traffic.
- Log is held in memory with a linear scan - fine for the demo, not for millions of events.
