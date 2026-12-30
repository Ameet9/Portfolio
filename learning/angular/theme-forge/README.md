# ThemeForge

Light / dark / system theme switching for Angular, built on CSS variables.

- `ThemeService` (root): `mode$` (BehaviorSubject: late subscribers get the current choice), `resolved$` (what is really shown, de-duplicated), `set()`, `cycle()`.
- Writes `data-theme` and `color-scheme` on `<html>` through **Renderer2** (no direct DOM mutation, SSR-friendlier). `color-scheme` makes native controls and scrollbars follow.
- `system` mode follows live OS changes through `matchMedia('(prefers-color-scheme: dark)')`; the listener is removed on destroy.
- Persists to `localStorage` under `theme-mode`. A missing, tampered or unknown value falls back to `system`; storage that throws on read/write (private mode, blocked cookies, quota) or is absent never breaks the app.
- **FOUC avoidance**: a tiny inline script in `index.html` sets `data-theme` before first paint, so a dark-mode user never sees a white flash while Angular boots. Its rule mirrors `resolveTheme()`; the two must be kept in sync by hand.
- `storage` and `matchMedia` are injection tokens (`THEME_STORAGE`, `MATCH_MEDIA`), which is what makes the service testable without a real browser state.

```
npm test      # ng test, ChromeHeadless (set CHROME_BIN if Chrome is not found)
npm run build
```
In this repo `node_modules` is a junction to `../zoneless-lab/node_modules` (same Angular 18 dependency set); run `npm install` here for a standalone checkout (no lockfile is committed).

## Verified
- 17 Karma/Jasmine tests in headless Chrome pass: pure helpers, defaults, restore, tampered value, persist+emit, BehaviorSubject replay, invalid `set`, cycle, live OS change (system vs explicit mode), no re-emit when the resolved theme is unchanged, throwing/absent storage, listener cleanup, and the component.
- 7 mutants caught (no stored-value validation, no OS listener, listener leak, unguarded write, no `color-scheme`, no `distinctUntilChanged`, system ignoring the OS).
- Real Chrome (puppeteer-core against the production build, a fresh browser context per scenario):
  - With **all JS blocked**, the inline script alone gave `data-theme=dark` and a dark `<html>` background (`rgb(14,17,22)`) for an OS-dark user, and for a stored-dark / OS-light user. That is the FOUC fix working without Angular.
  - Button cycles system → light → dark; choice persisted and restored after reload; switching to `system` and then flipping the emulated OS scheme to dark updated the page live.
- An early version of my browser check shared `localStorage` between scenarios and gave misleading "dark" results; I fixed the harness to use isolated contexts and re-ran.

## Not verified / notes
- The inline script is checked in Chrome only through that browser run, not by a unit test; there is no automatic guard that it matches `resolveTheme()`.
- No SSR run. Renderer2 and `DOCUMENT` are used so it should work, but that is untested.
- Only Chrome. Safari/Firefox `matchMedia` change events are older-API-prone (`addListener`); not covered.
- Accessibility: the button has a descriptive `aria-label` and a focus outline; colour contrast was not measured.
