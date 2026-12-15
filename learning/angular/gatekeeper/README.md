# Gatekeeper: lazy routes, guards and a resolver (Angular standalone)

```bash
npm install && npm start     # mock login at /login
npm test
```

## Router lifecycle in this app
`canMatch` -> `canActivate` -> `resolve` -> component. Each step can stop or redirect, so the component never renders half-loaded or unauthorized.

| Piece | File | Behavior |
|---|---|---|
| Mock auth | `auth.service.ts` | Role is a **signal** (`viewer`/`admin`/null); guards read it live, so toggling the role re-evaluates on the next navigation. Admin implies viewer. |
| `authGuard` | `guards.ts` | Functional `CanActivateFn`. Logged out -> `UrlTree` to `/login?returnUrl=...`; wrong role -> `/denied`. Returns a `UrlTree`, not `false`, so the user is never left stranded. Required role comes from route `data`. |
| `adminMatch` | `guards.ts` | `CanMatch` on `/users`: a non-admin does not match the route at all and falls to the `**` 404, as if it did not exist. `/reports` uses `CanActivate` only (matches, then redirects to `/denied`), so you can see both behaviors. |
| `statsResolver` | `resolvers.ts` | Pre-fetches dashboard stats (500 ms mock delay). Error -> `RedirectCommand` to `/error`; without a catch the navigation would silently cancel. |
| Lazy loading | `app.routes.ts` | Every feature is `loadComponent(() => import(...))`: separate chunk, downloaded on first visit. Resolved data reaches the component as an `input()` via `withComponentInputBinding`. |

## Preloading
`SelectivePreloadStrategy` (`preloading.ts`, wired with `withPreloading`) preloads only routes that opt in via `data: { preload: true }`. Only `/dashboard` does, so its chunk is fetched in the background after startup, while `/users` and `/reports` (admin areas most users never open) stay strictly on demand. This sits between load-on-visit and `PreloadAllModules`. Preloading fetches code only; guards and the resolver still run on real navigation, and the JS is public anyway.

## Security notes
- Guards are a **UX control only**. Anyone can edit client state; real authorization must be enforced server-side on every API call.
- `returnUrl` is only followed if it starts with a single `/` (blocks open redirects such as `//evil.com`).

## Verification
Jasmine tests (18, run headless in Chrome; includes the preloading strategy and a check that only `dashboard` is flagged): guard outcomes (logged out, viewer, admin, reactive role flips, malformed route data), `CanMatch`, resolver success and failure, and router integration with `RouterTestingHarness` (redirects, 404 fall-through vs `/denied`, resolved data rendered, `/error` on failure).

## Limits
No real login or token; tests cover guard logic and routing, not bundle splitting (check the chunk list in `ng build` output).
