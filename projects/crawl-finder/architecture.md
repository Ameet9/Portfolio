# Crawl Finder: Architecture

```
┌──────────────────────────── Browser ────────────────────────────┐
│ React + TypeScript + Tailwind + Lucide (Vite)                    │
│  SearchForm ─► POST /api/crawls                                   │
│  CrawlView  ◄─ EventSource /api/crawls/:id/events (SSE)           │
│   ├ ProgressPanel, StatCards                                      │
│   ├ ResultsTable (filter, sort, expand, copy, open, view HTML)    │
│   ├ ImageGallery (image searches)                                 │
│   └ PagesList (status per discovered URL)                         │
└───────────────────────────────┬──────────────────────────────────┘
                                │ JSON + SSE
┌───────────────────────────────▼──────────────────────────────────┐
│ Express + TypeScript (server/)                                    │
│  routes.ts ── validation ── JobManager (in-memory Map, TTL)       │
│                                 │ creates                         │
│                          CrawlJob (EventEmitter)                  │
│   ┌─────────────────────────────┼───────────────────────────────┐ │
│   │ BFS queue ─► worker pool (concurrency) ─► RateLimiter        │ │
│   │      ▲             │                                         │ │
│   │      │       PageFetcher ──► Renderer (Playwright, pooled)   │ │
│   │      │             │              │ every request routed ▼   │ │
│   │      │             └──────► SafeHttpClient (SSRF guard,      │ │
│   │      │                       pinned DNS, redirects, retries) │ │
│   │      │             ▼                                         │ │
│   │  LinkExtractor ◄─ Cheerio ─► Extractor (tag/text/sel/meta)   │ │
│   │  UrlPolicy (normalise, same-site, skip rules, traps)         │ │
│   │  RobotsCache (robots-parser)                                 │ │
│   └──────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

## Repository layout

```
crawl/
├─ spec.md, tasks.md, architecture.md, README.md, .env.example
├─ package.json            npm workspaces: server, client
├─ server/
│  ├─ src/
│  │  ├─ index.ts          Express app bootstrap, static client in production
│  │  ├─ config.ts         env parsing with defaults and hard limits
│  │  ├─ routes.ts         REST + SSE endpoints
│  │  ├─ jobs.ts           JobManager: create, get, stop, expire
│  │  ├─ crawler/
│  │  │  ├─ CrawlJob.ts    BFS loop, worker pool, stats, events
│  │  │  ├─ safeHttp.ts    guarded HTTP client
│  │  │  ├─ ssrf.ts        address and host checks
│  │  │  ├─ urlPolicy.ts   normalisation, same-site, skip and trap rules
│  │  │  ├─ robots.ts      robots.txt cache
│  │  │  ├─ renderer.ts    Playwright browser pool and request interception
│  │  │  ├─ fetchPage.ts   static vs rendered fetch, retries
│  │  │  ├─ links.ts       link extraction from HTML
│  │  │  ├─ extract.ts     search modes
│  │  │  └─ rateLimiter.ts
│  │  ├─ export.ts         JSON and CSV serialisation
│  │  └─ types.ts          shared types (mirrored in client/src/types.ts)
│  └─ test/                node:test unit + integration tests
├─ client/                 Vite React app
│  └─ src/
│     ├─ App.tsx, main.tsx, index.css
│     ├─ api.ts            fetch + EventSource helpers
│     ├─ useCrawl.ts       state machine fed by SSE
│     └─ components/       SearchForm, CrawlView, ProgressPanel, StatCards,
│                          ResultsTable, ResultRow, ImageGallery, PagesList,
│                          HtmlModal, ui helpers
└─ sample-site/            local multi-level test site + "external" decoy server
```

## Frontend

* **State.** `useCrawl` holds `{ job, stats, pages, results }`. On start it POSTs the form, then opens an `EventSource`. The first event is always a full `snapshot`, so a reconnect after a network hiccup simply replaces state (idempotent). Incremental events (`page`, `results`, `stats`) are merged; results are appended in arrival order, which is BFS page order.
* **Views.** One page app with two views: `Home` (form) and `CrawlView` (live and final are the same component, so results appear progressively and nothing jumps when the crawl ends). Tabs inside `CrawlView`: Results, Gallery (only for image results), Pages, Log.
* **Tables.** Results are filtered (free text, result type, "only page …") and sorted (BFS order, page URL, type) in memory with `useMemo`. The list renders in pages of 100 rows to stay fast on large crawls.
* **Actions.** Copy (Clipboard API with a fallback), open the original page (`target=_blank rel=noopener noreferrer`), view extracted HTML in a modal with a copy button. HTML is shown as escaped text, never injected.
* **Export.** Links to `/api/crawls/:id/export?format=json|csv` so large exports stream from the server.
* **Styling.** Tailwind v4 via `@tailwindcss/vite`, Inter font, neutral palette with one indigo accent, rounded-xl inputs, soft borders and shadows, responsive from 360 px up.

## Backend

* **Express** serves `/api/*` and, in production, the built client from `client/dist`. JSON body limit 32 KB. CORS is only enabled for `CORS_ORIGIN` (the Vite dev server by default). Basic security headers are set manually.
* **JobManager** keeps jobs in a `Map`. It enforces `MAX_CONCURRENT_JOBS`, deletes finished jobs after `JOB_TTL_MINUTES`, and stops all jobs on shutdown.
* **SSE** endpoint writes `event:` / `data:` frames, sends a heartbeat comment every 15 s, and unsubscribes on client disconnect. Result events are batched per page.

## Crawler

### BFS loop

```
queue ← [ {url: start, depth: 0} ];  seen ← { key(start) }
while (queue not empty or workers busy) and crawled < maxPages and not stopped:
    item ← queue.shift()                      // FIFO = BFS order
    if depth > maxDepth or robots disallow → mark skipped, continue
    await rateLimiter.wait()
    page ← fetchPage(item.url)                // retries inside
    if page.finalUrl differs: mark key(finalUrl) seen; if off-site → skip
    links ← extractLinks(page.html, page.finalUrl)
    for link in links:
        k ← key(link)
        if internal(link) and not seen(k) and not skipRule(link):
            seen.add(k); queue.push({url: link, depth: depth+1})
    matches ← extract(page.html, query, mode)
    emit page + results + stats
```

`concurrency` async workers share the queue. Because children are appended after their parent finishes and parents are taken in FIFO order, depths are dequeued in non-decreasing order.

### SafeHttpClient

Built on Node's `http`/`https` with a custom `lookup` function: it resolves all addresses with `dns.lookup({ all: true })`, rejects if any address is non-public (see `ssrf.ts`, built on `ipaddr.js`), and hands the validated address to the socket. TLS still verifies the certificate against the host name (SNI is set). Redirects are followed manually so each hop is re-validated. Responses are decompressed (gzip, deflate, br) and capped at `MAX_RESPONSE_BYTES`. Errors are typed (`BlockedError`, `TimeoutError`, `HttpError`, `TooLargeError`) so the UI can show meaningful messages.

Pages are parsed by `parseHtml.ts`, which stops at 512 nested elements (the depth browsers cap at). Without it, a 500 KB page of nested tags blocks the process for over a minute, and a synchronous parse cannot be interrupted by the time budget.

### Rendering (Playwright)

* One shared headless Chromium, launched lazily; one browser context per job (user agent, no service workers, no downloads, JavaScript on).
* `context.route('**/*')` intercepts **every** request. The main document is fulfilled with the HTML the SafeHttpClient already fetched (so redirects and SSRF checks are done once, server-side). Sub-resources: `GET` scripts, XHR/fetch, stylesheets and documents are fetched through the SafeHttpClient and fulfilled; images, media and fonts are aborted (not needed for extraction, speeds things up); any non-GET request is aborted (no state changes). WebSockets are closed.
* After `domcontentloaded`, the renderer waits for network idle (capped at `RENDER_WAIT_MS`), then reads `page.content()`. Dialogs are dismissed and pop-ups closed.
* If Chromium cannot launch, the job logs a warning and continues in static mode.

### Extraction

Cheerio loads the final HTML once per page. `links.ts` collects `a[href]` and `area[href]`, resolving against `<base href>` and the final URL. `extract.ts` implements the four modes; each match becomes:

```ts
interface MatchResult {
  id: string; seq: number;            // seq = global order of discovery
  pageUrl: string; pageTitle: string; depth: number;
  kind: 'image' | 'link' | 'element' | 'text' | 'meta';
  match: string;                      // one-line summary for the table
  details: Record<string, unknown>;   // structured fields per mode
  html?: string;                      // outer HTML where applicable
}
```

### Limits and memory

Everything is in memory. `MAX_RESULTS` caps results per job, `MAX_MATCHES_PER_PAGE` per page, HTML snippets are truncated to 5 KB, and jobs expire. A single crawl of the default 200 pages fits comfortably in tens of MB.

## Online mode (hosted)

The job API above keeps crawls in memory and streams them over a second request (SSE), which needs one long-lived process. Serverless hosts give no such guarantee: the request that starts a job and the one that reads it can land on different instances. So the hosted version uses a different shape:

```
Browser (/crawl page)                      Vercel Function api/crawl.ts
  POST /api/crawl {url, query, …}  ───────►  online.ts: validate ─ SSRF precheck ─ IP/concurrency limits
  read NDJSON lines  ◄─────────────────────  new CrawlJob(…) → each event written as one JSON line
  AbortController.abort()  ────────────────►  stream cancelled → job.stop()
```

* **One request = one crawl.** No job ids, TTLs or storage. The response stays open until `done`, which also makes "stop" trivial and leak-free.
* **Same crawler.** `CrawlJob`, `safeHttp`, `urlPolicy`, `robots` and the extractors are reused unchanged; only the orchestration differs. `validate.ts` holds the request parsing both APIs share.
* **NDJSON over `fetch` instead of SSE**, because `EventSource` cannot send a POST body, and a single streamed response needs no reconnect logic. Export happens in the browser from the streamed data.
* **Public-safe settings** are built in `loadOnlineSettings()` (private targets and rendering always off, clamped limits, time budget under the function's 300 s `maxDuration`).
* **Why not a container host?** A long-running server (Render, Fly, Cloud Run) could run the full job API with Playwright, but needs a new account, billing and secrets. The stateless design runs on the Vercel project the portfolio already uses. Its trade-offs: no JavaScript rendering online, and rate limits are per instance. The Vercel Firewall can add a global rate limit on `/api/crawl` if traffic grows.
* The local Express server also mounts `POST /api/crawl`, so the portfolio page can be developed against it.

## Testing

* **Unit**: URL normalisation, same-site checks, skip and trap rules, SSRF address checks, mode detection, each extractor.
* **Integration**: `sample-site/server.ts` starts the multi-level site on `localhost:5055` and a decoy "external" site on `127.0.0.1:5056` that counts hits. Tests run full crawls (static and rendered) with `ALLOW_PRIVATE_TARGETS=true` and assert the exact set of crawled pages, zero external hits, deduplication, extraction output, failure handling, robots compliance and SSE progress.
* **Online mode** (`test/online.test.ts`): a full NDJSON crawl with clamped options, SSRF refusals through the public handler, input/body/method validation, the origin policy, the per-IP limit, and stop-on-cancel.
