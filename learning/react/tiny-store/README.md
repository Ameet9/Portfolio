# TinyStore — a Zustand-style store on `useSyncExternalStore` (React 18)

~100 lines: `createStore`, `useStore(store, selector, isEqual?)`, `shallowEqual`, `logger` and `persist` middleware.

## Why it re-renders less than Context
A Context value change re-renders **every** consumer. `useStore` subscribes each component to a *slice*; the component
re-renders only when that slice changes. A test measures it: after changing `a`, Context re-renders both consumers
(2/2) while the store re-renders only the one reading `a`.

## Design points (each has a test)
- Immutable state; a `setState` that changes nothing keeps the same snapshot and **does not notify**.
- Snapshots must be stable for `useSyncExternalStore`. Object-returning selectors are memoised per state and reuse the previous
  selection when `isEqual` (e.g. `shallowEqual`) says nothing changed, so they cannot loop.
- Changing the selector between renders is re-evaluated once. (The first version cached by state only and showed the **old** slice
  after `rerender` with a different selector; a test caught it.)
- Notification iterates a copy of the listeners: unsubscribing or subscribing inside a listener is safe.
- Middleware wrap `set`; first in the array is outermost. `persist` writes only whitelisted keys, tolerates quota errors;
  `loadPersisted` never trusts stored JSON (ignores arrays, corrupt JSON, unknown keys, `__proto__`).

## Run
`npm install`, `npm run dev` (render counters per component), `npm test`, `npm run build`.

## Verification
- 16 vitest tests pass (jsdom, StrictMode included); `tsc --noEmit` and `vite build` succeed.
- Mutation checks, each caught: always notify, mutate state in place, no selection reuse, persist without allow-list, listener-list not copied.
- Not done: real-browser run of the demo; concurrent-rendering (transitions) stress tests; devtools integration; async actions.
