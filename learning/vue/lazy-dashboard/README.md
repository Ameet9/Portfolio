# Lazy-loaded dashboard: `defineAsyncComponent` + per-widget `<Suspense>`

Three widgets (revenue chart, recent orders, key stats), each its own code-split chunk, each with its own loading skeleton and its own error boundary with Retry.

```bash
npm install
npm run dev            # try ?stats=5000   ?fail=orders   ?revenue=200&orders=200&stats=200
npm test               # 9 tests (vitest + jsdom + @vue/test-utils)
npm run build          # vue-tsc type-check + vite build
```

## Structure
| File | Role |
|---|---|
| `widgets/*.vue` | Each does `await fetchSimulated(...)` at the top of `<script setup>`. That makes `setup()` async, which is what `<Suspense>` waits on |
| `lib/lazyWidget.ts` | `defineAsyncComponent` plus automatic retry (2 retries, 300 ms/600 ms backoff) for chunk-load failures |
| `components/WidgetFrame.vue` | One `<Suspense>` + one `onErrorCaptured` per widget. Returns `false` so a failure doesn't propagate. Retry bumps a `key`, re-running the widget |
| `components/Dashboard.vue` | Declares the three `import()`s and lays out the grid |
| `lib/options.ts`, `lib/sim.ts` | Demo knobs: `?revenue=&orders=&stats=` delays (ms, capped at 30 s, junk ignored) and `?fail=orders,stats` |

## Why per-widget boundaries
A single `<Suspense>` around the grid would show one spinner until the *slowest* widget finished and would let one rejection blank the whole dashboard. With one boundary per widget, a slow or broken panel is just a slow or broken panel.

## Verified
- **Tests:** every panel starts on a skeleton; the fast panel renders while the slow ones are still loading; a 20 ms widget is not delayed by a 600 ms one; a failing widget shows its own alert while the other two render; Retry returns to the skeleton and recovers once the backend is healthy; failures never reach the app-level error handler; chunk-load retry succeeds on attempt 3 and gives up after 1 try + 2 retries; URL option parsing.
- **Real browser** (headless Chrome against the production build; defaults 800 / 1500 / 2500 ms):
  ```
  JS requests (ms after navigation)
    129 index-*.js          <- entry bundle (78.6 kB, 31 kB gzip)
    248 RevenueChart-*.js   250 sim-*.js   251 RecentOrdersTable-*.js   252 StatsPanel-*.js
  panels visible at: Revenue 1077 ms, Recent orders 1782 ms, Key stats 2784 ms
  ?fail=orders -> Revenue 936 ms, orders error 1620 ms, Key stats 2633 ms (the other two unaffected)
  ```

## What to take from the Network result (and what not to)
The widget code is **not in the entry bundle** (each is 0.6-0.8 kB plus a shared 0.6 kB chunk), and each panel's content arrives on its own schedule. But all three chunks were requested within ~5 ms of each other, because all three widgets render immediately on this page. Code-splitting here buys a smaller first download, not "fetch only when needed". To defer a chunk until it is actually needed, gate it (`v-if` on visibility, a tab, or an `IntersectionObserver`). The chunks are tiny only because the widgets are tiny: the pattern pays off when a widget pulls in a charting library.

## Limits and trade-offs
- `<Suspense>` is still labelled experimental in Vue 3 (the console says so).
- Granularity: lazy-load per route/feature, not per tiny component, or you trade bytes for request overhead.
- The "API" is a timer. There is no cancellation, caching, or stale-while-revalidate, and Retry re-runs the setup from scratch.
- Not tested: slow-network chunk timeouts in a real browser (the retry path is tested with a failing loader), screen-reader behavior of the status/alert regions.
