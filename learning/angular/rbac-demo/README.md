# Angular RBAC Route Guards + Lazy-Loaded Admin

Three tiers: public home, user dashboard (any logged-in user), admin panel (admins only). The admin component is lazy-loaded, so its code is only downloaded after the guard allows navigation.

## Run

```bash
npm install
npm start                                              # http://localhost:4200
npm run build                                          # shows the lazy chunk
npx ng test --watch=false --browsers=ChromeHeadless    # 10 guard tests
```

## Structure

- `auth.service.ts`: `currentUser` signal (read-only to consumers) plus `isLoggedIn` / `isAdmin` computed values; `login(role)` / `logout()` with no backend.
- `auth.guards.ts`: functional `CanActivateFn` guards using `inject()`:
  - `canActivateDashboard`: logged in, else redirect to `/`.
  - `canActivateAdmin`: admin, else logged-in users go to `/dashboard?denied=admin`, anonymous users to `/`.
  - `hasRole`: data-driven variant (`data: { role: 'admin' }`).
- `app.routes.ts`: `/admin` uses `loadComponent: () => import('./admin/admin.component')`.

Guards return a `UrlTree` instead of calling `router.navigate()`, so the router handles the redirect as part of the same navigation (no race, easy to assert in tests).

## Verifying lazy loading

`npm run build` output lists the admin code as a separate lazy chunk (`admin-component`, ~0.5 kB) apart from the initial bundles (~230 kB raw). To see it in the browser: open DevTools -> Network, log in as a user and visit `/admin` (no chunk requested, redirected), then log in as admin and visit `/admin` (the chunk loads on demand).

## Security note

Frontend RBAC is UX, not security: anyone can modify client JS or call the API directly. The backend must enforce the same permissions. The lazy chunk is also not a secret; it is just not downloaded by users who never navigate there.

## Interview notes

- `CanActivateFn` vs class guards: plain functions with `inject()`, less boilerplate, tree-shakeable.
- Signals (synchronous, simple local state) vs RxJS (async streams); both are commonly mixed.
- Test guards via `TestBed.runInInjectionContext` per role, asserting `true` vs the redirect `UrlTree`.
- Trade-off of lazy loading: smaller initial bundle, small delay on first visit to that route.
