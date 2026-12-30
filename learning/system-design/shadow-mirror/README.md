# ShadowMirror: test a new version on live traffic without risking users

A mirroring layer that serves every request from the **primary** and sends a copy to a **shadow** (the new version) afterwards. The user always gets the primary's answer; the shadow's answer is only compared and counted. It finds behavioural regressions with real traffic before a release.

```bash
pip install -r requirements.txt
python demo.py            # v1 vs a v2 with a planted bug, via real FastAPI apps
python -m pytest -q       # 14 tests (asyncio)
```

## Idea (`shadowmirror.py`)
- **The user is never affected by the shadow.** The copy goes on a bounded queue after the primary has answered; background workers call the shadow with a timeout. Shadow errors and timeouts are counted and swallowed.
- **Bounded queue, drop on overflow.** If the shadow is slower than traffic, extra copies are dropped (and counted), not buffered without limit. Mirroring is best-effort by design.
- **Safe methods only by default (`GET`, `HEAD`).** A mirrored `POST /pay` would charge twice. Mirroring writes needs an isolated shadow datastore and explicit opt-in.
- **Credentials are stripped** (`Authorization`, `Cookie`, `X-Api-Key`, ...) from the copy.
- **Comparison:** status, then JSON equality after dropping configured volatile fields (timestamps, request ids) at any depth; non-JSON bodies are compared as bytes. Stored mismatches keep only 200 bytes per side and a bounded history.
- **Sampling:** a rate in [0, 1] with an injectable RNG for deterministic tests.

## Demo (measured)
`demo.py` mirrors 1,000 requests from a v1 pricing endpoint to a v2 that truncates instead of rounding: 1,000 compared, 556 matches, **444 mismatches (44.4%)**, for example `price: 483.0` vs `482.99`. The "users" received v1's answers throughout. This runs both apps in-process through `httpx.ASGITransport`, so there is no real network and the timings mean nothing.

## Tests
Matching and mismatching shadow, status difference, **a 5-second shadow does not delay 20 user calls (under 0.2 s total)**, crashing shadow, queue-full dropping, primary errors propagate and mirror nothing, unsafe methods skipped, credentials stripped, sampling rate (about 25% of 4,000), zero sampling, volatile-field comparison, config validation. **Mutation checks, each caught:** awaiting the shadow inline, keeping credentials, and mirroring `POST`.

## Not covered
- It is a library with an in-process demo, not a proxy in front of real servers (that would be Envoy/NGINX `mirror`, or a service mesh); I did not run it against real network services.
- Non-deterministic endpoints (random ids, time) will show mismatches unless you list those fields in `ignore_fields`.
- It does not isolate the shadow's side effects; a shadow that writes to the production database defeats the purpose.
- Dropped requests mean the comparison is a sample, not a complete audit.

## Interview answers
- **Shadowing vs canary:** canary sends *real* users to the new version (real risk, real feedback); shadow sends *copies* (no user risk, but no real-world user outcomes).
- **Why bounded queue + timeout?** The mirror must be strictly less important than the user path; unbounded buffering turns a slow shadow into an outage.
- **Danger zones:** writes, rate-limited third parties, PII leaving the trust boundary.
