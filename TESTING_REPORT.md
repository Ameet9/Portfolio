# Testing report

Run 2026-12-26 on Linux, Node 22, Python 3.12, Chromium.

| Suite | Command | Result |
|---|---|---|
| Site: lint, types, build | `npm run lint`, `npm run build` | Pass |
| Site: unit | `npm test` | 31 passed |
| Site: browser | `npm run test:e2e` | 48 passed (16 checks on desktop, tablet and phone) |
| Site: dependency audit | `npm audit` | 0 advisories |
| Crawl Finder: types | `npm run typecheck` | Pass |
| Crawl Finder: unit, integration, online | `npm test` | 23 passed |
| API: ruff, mypy, pytest | see README | Pass, 4 passed |
| `learning/`: Python projects with tests | `pytest` in each of 78 folders | 73 pass; 1 needs Redis; 4 hold scripts, see below |
| `learning/`: React and Vue projects with tests | `npx vitest run` in each of 10 folders | 156 passed |
| `learning/`: Angular projects with tests | `ng test` in each of 7 folders | 95 passed |

## What the browser checks cover

Every page, in light and dark, on three screen sizes: no console errors, no sideways scrolling, no WCAG A/AA violations found by axe. Also the menu, theme button, search, source links and resume printing. They run against the production build with the production security headers.

The crawl page was also tested by hand in a browser against the real crawler and its sample site: 16 pages crawled, 9 matches, the 2 deliberately broken pages reported as failed, CSV exported, and a cloud metadata address refused.

## Edge cases covered

Empty search results, unknown pages, network failure, a connection cut mid-crawl, rate limiting, invalid and oversized requests, private addresses, redirects off-site, hostile HTML, spreadsheet formulas in CSV.

## Not tested

- `learning/` projects without tests of their own (about 35).
- Four Python folders in `learning/` hold scripts rather than pytest tests. `daily-temperatures` was run and passes; `async-task-queue`, `cache-aside` and `idempotency-keys` need live services. The race test in `distributed-locking` needs a running Redis.
- The API's Docker image was not built.
- Safari and Firefox.
- Concurrent load on the live crawl function.
