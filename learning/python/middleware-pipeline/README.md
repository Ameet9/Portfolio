# Middleware Pipeline from Scratch

A mini framework core (`MiniApp`) with an Express/Django-style middleware chain: `middleware(request, next)`. Each layer can pass through, modify, or short-circuit (Chain of Responsibility).

```bash
python demo.py
python -m pytest -q   # 8 tests
```

## How the chain is built

```python
handler = final_handler
for mw in reversed(middlewares):
    handler = wrap(mw, handler)     # wrap() is a factory: binds mw and nxt per iteration
```

Building backwards means `middlewares[0]` is outermost. Replacing `wrap` with an inline `lambda req: mw(req, handler)` late-binds the loop variables and every layer ends up calling the last one (see `test_loop_closures_bind_each_layer_correctly`).

## Included middlewares

| Middleware | Behaviour |
|---|---|
| logging | Calls `next` first, logs method/path/status after (sees short-circuits) |
| auth | 401 without `Bearer secret`; handler never runs |
| rate limit | Sliding-window log per IP (5 per 10s), 429 when exceeded; injectable clock for tests |

## Order matters

Registered as logging -> rate limit -> auth: logging sees every outcome, and cheap rejection (rate limit) happens before anything expensive. If auth did a DB lookup, putting it first would spend that lookup on traffic you were going to reject anyway.

## Interview notes

- Pattern: Chain of Responsibility (servlet filters, Express, Django, Koa).
- Closure vs class: closures capture `next` with no state boilerplate; use a class when the middleware needs configuration or lifecycle (here, the factories close over config).
- Async: `next` becomes awaitable, `build_chain` produces `async def` wrappers; the pattern is identical.
- Not implemented: exceptions as control flow (error-handling middleware), request mutation ordering, per-route middleware.
