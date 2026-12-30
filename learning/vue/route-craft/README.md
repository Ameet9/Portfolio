# RouteCraft — a mini Vue router built from the History API

`src/router/` is about 150 lines: a path matcher, a router with guards, and `RouterView` / `RouterLink` components.

## How it works
1. **State**: one `shallowRef<Route>` is the single source of truth; `RouterView` renders `route.record.component` with the params as props.
2. **Matching**: `/users/:id` compiles to a regex with a named group; `:id` matches **one segment** only, static text is regex-escaped (a route `'/a.b+c/(x)'` is literal), `*` is the catch-all, trailing slash allowed, `%`-escapes decoded safely (a malformed `%E0%A4%A` does not throw).
3. **`push`** calls `history.pushState`, then **sets the state by hand** — `pushState` never fires `popstate`, so without that step the URL changes and the UI goes stale (two tests demonstrate both sides).
4. **`popstate`** (back/forward) re-resolves `location` and updates state. If a guard cancels a back navigation, the URL is pushed back to where the user was.
5. **Guards** (`beforeEach`) may return `true`, `false` (cancel) or a path (redirect). They can be async; a newer navigation supersedes a slower older one; redirect chains are limited to 10.
6. **`RouterLink`** is an `<a href>`; plain left-click navigates without reload, ctrl/meta/shift/alt/middle clicks are left to the browser (new tab). It sets `.active` and `aria-current="page"`.
7. **Security**: only same-origin absolute paths are navigable (`//evil.com`, `https://…`, `javascript:` and backslash tricks are refused, including when a guard returns them). The demo's `isLoggedIn` guard is UX only — the server must authorise protected data.

## Run
`npm install`, `npm run dev`, `npm test`, `npm run build`.

## Verification
- 25 vitest tests (jsdom) pass; `vue-tsc` + `vite build` succeed. jsdom prints "Not implemented: navigation" for the ctrl-click test; that is jsdom refusing a real link navigation and is expected.
- Mutation checks, all caught: no state sync after `pushState` (8 tests fail), no supersede check, no URL restore on a cancelled pop, no open-redirect check, ignoring modifier keys, `:id` swallowing `/` (2 fail), unescaped static segments, unguarded `decodeURIComponent`; removing the redirect limit makes the loop test hang (detected by timeout, not an assertion).
- **Not verified:** a real browser (all behaviour is jsdom); nested routes, named routes, route-level guards, scroll restoration, `hash` mode and base paths are not implemented; query values keep only the first duplicate key.
