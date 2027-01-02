# DeferDash — Angular control flow + `@defer` lazy-loaded dashboard

A dashboard of four widgets rendered with the built-in control flow (`@for … track w.id` with `@empty`, `@switch` for the status badges, `@if`-free) where each heavy widget sits in its own `@defer` block with `@placeholder` / `@loading` / `@error`:

| Widget | Trigger | Why |
|---|---|---|
| Chart (20 000-point SVG polyline) | default (browser idle), `@loading (after 100ms; minimum 500ms)` | needed soon, but not blocking first paint; `minimum` stops a 10 ms spinner flash |
| Accounts table (3 000 rows) | `on interaction` (the placeholder button) | only some users will open it |
| Comments | `on viewport` (placed below a 1 400 px spacer) | below the fold |
| Recommendations | `when showRecs()` (checkbox) | explicitly opt-in |

`npm run build` then `node verify-chunks.mjs` checks the lazy boundaries in the build output.

## Verified
- `ng test`: **15 Karma/Jasmine tests in headless Chrome 158, all pass.** Manual-defer tests (`DeferBlockBehavior.Manual`) drive each block through placeholder -> loading -> complete / error and assert the heavy component is *not created* until then (20 000 polyline points, 3 000 rows, etc.); `@for` track: reversing the list reuses the identical DOM nodes; `@empty`; `@switch` badges. A second group uses **live triggers in the real browser**: idle load, click on the placeholder, `IntersectionObserver` firing only after `scrollIntoView`, and the `when` condition after ticking the checkbox.
- Mutation check (8 hand-made mutants: each trigger removed/changed, `track $index`, dropped first widget, a `@switch` case, two polyline maths mutants): all 8 caught. (A mutant that breaks compilation also counts as "caught"; these were compile-valid.)
- `verify-chunks.mjs` parses `dist/` and follows `main.js`'s static imports: each widget's code (chart, table, comments, recs) is found only in lazy chunks; initial JS (excluding polyfills) is **117.4 kB**. I confirmed the checker really fails by temporarily adding an eager reference to the chart component (it reported the chart inside `main.js`).
- **A mistake I made first and measured:** my first version kept all widgets in one `widgets.ts` file together with the eager status badge. `ng build` produced *no lazy chunks at all* (`main.js` 122 kB) — the eager import of that file pulled everything in, exactly the silent failure `@defer` is prone to. Splitting one component per file, and moving the widgets' data generators into a module only the widgets import, fixed it (4 widget chunks + 1 shared generators chunk).

## NOT verified
- **Byte savings are tiny.** The fake widgets are small; the lazy chunks are 0.6–0.8 kB each. What `@defer` defers here is mostly *runtime CPU work* (building 20 000 points / 3 000 rows), not downloaded bytes. I did not measure load time or Lighthouse scores, and did not watch the Network tab in a headed browser; the chunk proof is from the build output and the tests.
- Only Chrome. No Safari/Firefox (`IntersectionObserver` and idle callbacks differ).
- `@loading` `after`/`minimum` timing is configured but the tests use manual mode, so the actual 100 ms / 500 ms delays are not asserted.
- `prefetch` triggers, SSR/hydration with `@defer`, and layout shift when placeholders swap for content are not explored.
