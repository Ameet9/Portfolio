# Crawl Finder: Implementation Tasks

Milestones are built in order; each ends with something runnable.

## M0. Planning
- [x] `spec.md`, `architecture.md`, `tasks.md`

## M1. Project skeleton
- [x] npm workspaces (`server`, `client`), TypeScript configs, scripts (`dev`, `build`, `start`, `test`)
- [x] `.env.example` and `config.ts` with defaults and hard limits
- [x] Express app with `/api/health`, security headers, CORS for dev

## M2. Safe networking
- [x] `ssrf.ts`: host and IP classification (ipaddr.js), opt-in private targets, metadata always blocked
- [x] `safeHttp.ts`: pinned DNS lookup, manual redirects, timeouts, size cap, decompression, typed errors
- [x] Retry with exponential back-off and `Retry-After`

## M3. URL policy and robots
- [x] Normalisation (case, ports, fragments, slashes, index files, tracking params, sorted query)
- [x] Same-site check (www-equivalent, optional subdomains)
- [x] Skip rules for state-changing routes and non-HTML extensions
- [x] Trap detection (length, depth, repeated segments)
- [x] robots.txt cache with crawl-delay

## M4. Crawl engine
- [x] BFS queue + worker pool + rate limiter
- [x] Static page fetch (HTML only)
- [x] Playwright renderer with full request interception, GET-only, dialogs/pop-ups/downloads blocked
- [x] Fallback to static when Chromium is unavailable
- [x] Link extraction and enqueueing, redirect dedup, off-site redirect handling
- [x] Stats, page records, events, stop, job timeout

## M5. Extraction
- [x] Mode auto-detection
- [x] Tag search (img with lazy/srcset/picture/broken handling, a, generic)
- [x] Text search with context and element path
- [x] CSS selector search with validation
- [x] Metadata search (title, description, canonical, robots, OG, Twitter, hreflang)
- [x] Per-page and per-job caps

## M6. API
- [x] `POST /api/crawls` with validation and readable errors
- [x] Snapshot, SSE stream (snapshot first, heartbeat), stop
- [x] JSON and CSV export (CSV-injection safe)
- [x] Job TTL and concurrent-job limit

## M7. Frontend
- [x] Home: hero, form, mode selector with detected-mode hint, examples, advanced settings, how-it-works
- [x] Crawl view: progress bar, live stats, current URL, stop button
- [x] Results table: expandable rows, copy, open page, view HTML modal, filters, sorting, pagination
- [x] Image gallery with previews, broken-image fallback
- [x] Pages tab (status, depth, HTTP code, errors) and log tab
- [x] Export buttons, error banners, responsive layout

## M8. Verification
- [x] Sample site: multiple levels, JS-rendered page with JS-only links, external links to a decoy server, duplicates, redirects, robots-disallowed area, state-changing links, 404/500/flaky pages, images (lazy, broken), product cards, metadata
- [x] Unit tests and integration tests (static + rendered)
- [x] Manual run of the full app in a headless browser, screenshots

## M9. Docs
- [x] README with setup, configuration, usage, security notes, testing
