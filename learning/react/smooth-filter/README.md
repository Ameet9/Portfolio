# SmoothFilter — useTransition & useDeferredValue

A 10 000-row filterable list (each row does deliberate CPU work) with a three-way mode switch in one app: **naive** (list filters on the raw input state), **`useDeferredValue`** (list filters on a deferred copy of the input value) and **`useTransition`** (the list query is set inside `startTransition`, with `isPending` driving an "updating…" indicator). The input is always bound to the urgent state, so it never lags. The list is `memo`'d so it only re-renders when its query changes.

`npm test` runs vitest + jsdom; `npm run dev` to try it in a browser (toggle the mode and type fast).

## Verified
`npm test` — 17 tests, `tsc --noEmit` and `vite build` pass:
- data helpers (deterministic generation, validation, case-insensitive name/description filter, blank = match all, returns a copy) and per-mode behaviour (final rows are exactly the matching ones, empty result and recovery, re-filter when `items` changes).
- **Scheduling, observed without `act()`** (real React scheduler in jsdom, 1 500 rows, heavy rows): typing 5 keystrokes, I read the DOM right after each one. Naive: the list had already re-rendered inside every keystroke (5 list commits, per-keystroke blocking 109/47/18/20/20 ms — it shrinks because the filtered list gets smaller). `useTransition` and `useDeferredValue`: the input was current after every keystroke, the list still showed the old query (0 list renders inside keystrokes, about 3–4 ms each), then it caught up to the final text with **1 list commit instead of 5** (the intermediate queries were skipped). `isPending` showed "updating…" right after a keystroke and cleared afterwards, in both concurrent modes.
- Mutation check (manual, 18 mutants across the component and data helpers): 17 caught; the survivor is the `opacity` of the status text (cosmetic — its text is asserted instead).

## NOT verified
- **No real browser.** All timings come from jsdom, whose DOM is far slower and different from a real browser's; absolute milliseconds mean nothing in a browser, only the ordering (urgent update first, list later, fewer commits) is what was checked. I did not measure frame rates or run Lighthouse/Profiler.
- The brief's stretch step (`<Suspense>` interaction with an async data source) is **not built**.
- A transition does not move work off the main thread: the list render is still synchronous JS, just interruptible/reorderable. A very expensive single row would still block. Virtualisation or a Web Worker is the real fix for that.
- Only tested with React 18.3.
