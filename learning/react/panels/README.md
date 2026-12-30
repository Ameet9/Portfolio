# Panels: a Suspense dashboard where each widget fails and loads on its own

Four widgets fetch independently. Each sits in its own Error Boundary and Suspense boundary, so a slow or failing widget never blocks or crashes the others. The "resource" mechanism that Suspense relies on is built by hand.

```bash
npm install
npm run dev        # ?fail=orders,health forces failures; ?slow=users:5000 makes one widget slow
npm test           # 13 tests (vitest + Testing Library, fake timers)
npm run build      # tsc + vite build
```

## How Suspense works (`src/lib/resource.ts`, about 20 lines)
`wrapPromise(promise)` returns `{ read() }`:
- **pending:** `read()` *throws the promise*. React catches it, shows the nearest `<Suspense fallback>`, and re-renders when it settles.
- **success:** `read()` returns the value.
- **error:** `read()` throws the Error, which the nearest Error Boundary catches.

## Render-as-you-fetch
`Dashboard` starts all four fetches in a lazy `useState` initializer, once and before any child renders, so they run in parallel. With fetch-on-render a nested widget only begins fetching after its parent has rendered, which gives a waterfall. A test shows 2000 ms for fetch-on-render and 1000 ms for render-as-you-fetch with the same delays.

## Failure isolation and retry
- Every `Panel` is `ErrorBoundary` > `Suspense` > widget.
- The Error Boundary is a class component, because React has no hook for `getDerivedStateFromError` / `componentDidCatch`.
- Retry swaps in a **new resource for that widget only**. A resource is immutable, so an old promise resolving late can't overwrite a newer one. A test asserts that the failed widget's fetch count goes from 1 to 2 and the other three stay at 1.
- `?fail=` and `?slow=` are parsed as untrusted input: unknown names (including `__proto__`) and bad or huge numbers are ignored.

## Verified
- 13 tests pass. Mutation check: making Retry rebuild *all* resources fails the "only the broken widget" test.
- `tsc` and `vite build` OK (146 kB, 47 kB gzip).
- Real headless Chrome against the build, with delays 300/600/900/1200 ms: the panels became ready at 654, 939, 1199 and 1492 ms (about 350 ms of page load included), and each came in on its own schedule. With `?fail=orders`, only one panel showed an alert and Revenue rendered normally. No page errors.

## Limits
- It is a teaching implementation. Production code should use React Query, SWR or Relay, which add caching, request deduplication, invalidation, and refetch on focus. This resource has none of those.
- A failed fetch is never cached or retried automatically. Only the Retry button refetches.
- There is no abort or cancellation, so a fetch from a panel that has unmounted still completes.
- The API is a mock (random delay and 15% random failure unless overridden).
- React 18 `Suspense` here wraps a hand-rolled resource. The React 19 `use()` hook is the supported way to read promises in new code.
