# QuickFind — a typeahead that cannot show stale results (Vue 3)

A search box built as a composable (`useDebouncedSearch`) plus an accessible component (`TypeaheadBox`).
It exists to demonstrate the classic bug and the three layers that fix it.

## The bug
Type `l`, `la`, `lap`. Three requests go out. The one-letter query is the slowest, so it returns **last** and
overwrites the results for `lap`. The user sees results for something they are no longer searching for.

## The fix, in three independent layers
| Layer | What it does | Option (default on) |
|---|---|---|
| Debounce | wait until typing pauses; one request instead of one per key | `debounce` / `delay` |
| Abort | `AbortController` cancels the previous request | `cancel` |
| Sequence guard | drop any response that is not for the newest request, even if the transport ignored the abort | `guard` |

Abort alone is not enough: not every client honours a signal, and a response can already be in flight. The guard
alone wastes bandwidth. Each layer is switchable so the tests (and the demo's "naive" radio button) can show the bug.

## Also handled
Empty/short query clears results and cancels in-flight work; errors from superseded requests are ignored;
unmounting clears the timer and aborts the request; highlighting returns segments (rendered via `<mark>`), never HTML,
so hostile result text is inert; ARIA combobox/listbox, arrow keys with wrap, Enter, Escape, live status region.

## Run
```
npm install
npm run dev      # naive vs fixed toggle, request counter, 900 ms latency on 1-character queries
npm test         # vitest + fake timers
npm run build
```

## Verification (honest)
- 16 vitest tests pass, `npm run build` succeeds.
- The naive configuration is reproduced in a test (3 requests, stale response wins).
- Mutation checks: removing the sequence guard fails 3 tests; removing abort-on-new-search fails 1; removing cancel-on-clear fails 1.
- **Not done:** a real-browser run of the demo page. The behaviour is verified with fake timers and a controllable fake transport only.
