# Crawl Finder

Crawl every internal page of a website and find anything inside it: images, links, headings, any HTML tag, CSS selector, text, or page metadata. Each match comes with the exact page URL where it was found.

* **Breadth-first, same-domain crawler.** Starts at the homepage and follows internal links level by level, including links that only appear after JavaScript runs (headless Chromium via Playwright). External sites are never requested.
* **Four search modes.** HTML tag (`img`, `a`, `h1`…), text (`pricing`), CSS selector (`.product-card`), and metadata (`meta`). *Auto* mode works out which one you mean.
* **Live progress.** Results stream in over Server-Sent Events while the crawl runs. Stop at any time.
* **Results dashboard.** Stats, filterable/sortable results table with expandable details, copy, open page and view HTML, an image gallery, a per-page status list, and JSON/CSV export.
* **Safe by default.** SSRF protection with pinned DNS, robots.txt respected, GET-only, no form submission, no login/cart/logout routes, rate limiting, retries and timeouts.

See [`spec.md`](spec.md) for the full behaviour, [`architecture.md`](architecture.md) for how it is built, and [`tasks.md`](tasks.md) for the milestones.

## Requirements

* Node.js 20 or newer (tested on 22)
* npm 9+
* Chromium for Playwright (installed with one command below). Without it, the crawler still works on static HTML and tells you JavaScript rendering is unavailable.

## Setup

```bash
npm install                     # installs server and client (npm workspaces)
npx playwright install chromium # headless browser for JavaScript-rendered sites
cp .env.example .env            # optional: adjust limits and defaults
```

## Run in development

```bash
npm run dev
```

* Frontend: http://localhost:5173 (Vite, proxies `/api` to the backend)
* Backend API: http://localhost:4000

## Run in production

```bash
npm run build
npm start          # serves the API and the built frontend on http://localhost:4000
```

## Try it on the bundled sample site

The sample site has several levels of pages, a JavaScript-rendered page whose links only exist after scripts run, duplicate URLs, redirects, a robots.txt-blocked area, login/cart/logout links, broken pages, a flaky page, images (lazy, broken, `<picture>`), product cards and metadata. Its external links point at a decoy server that must never receive a request.

SSRF protection blocks `localhost`, so allow local targets **for testing only**:

```bash
# in .env
ALLOW_PRIVATE_TARGETS=true
```

```bash
npm run sample-site   # http://localhost:5055 (+ decoy on 127.0.0.1:5056)
npm run dev           # in another terminal
```

Open http://localhost:5173, enter `http://localhost:5055`, and search for `img`, `pricing`, `.product-card` or `meta`.

## Tests

```bash
npm test
```

Runs unit tests (URL normalisation, same-site rules, skip/trap rules, SSRF checks, mode detection, every extractor, CSV safety) and end-to-end crawls of the sample site through the real HTTP API and SSE stream. The integration tests verify that:

* every reachable internal page is crawled, in BFS order, including pages linked only from JavaScript-rendered content and from data loaded with `fetch()`;
* the decoy external server receives zero requests, including through an off-site redirect;
* duplicate URL forms (trailing slash, fragment, `utm_*`, `index.html`, query order, redirect targets) are fetched exactly once;
* robots.txt-disallowed pages, login/logout/cart/add-to-cart routes and PDF links are never requested, and a `POST` fired by page JavaScript is blocked;
* `img`, text, selector and metadata extraction return the expected values;
* 404 and 500 pages are reported as failed, a 503 is retried and succeeds, and the crawl carries on;
* page and depth limits, Stop, JSON/CSV export and input validation work;
* private, loopback and cloud metadata targets are refused when the opt-in flag is off.

The rendered-crawl tests need Chromium (`npx playwright install chromium`).

## Configuration

All settings live in `.env` (see [`.env.example`](.env.example)). The UI's *Advanced settings* can override the defaults per crawl, within the hard limits.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `4000` | API port (also serves the built frontend). |
| `CORS_ORIGIN` | `http://localhost:5173` | Browser origin allowed to call the API in development. Empty disables CORS. |
| `ALLOW_PRIVATE_TARGETS` | `false` | Allow localhost and private networks. **Local testing only.** Metadata/link-local addresses stay blocked. |
| `DEFAULT_MAX_PAGES` | `200` | Pages fetched per crawl. |
| `DEFAULT_MAX_DEPTH` | `6` | Link levels below the homepage. |
| `DEFAULT_CONCURRENCY` | `3` | Pages fetched in parallel. |
| `DEFAULT_DELAY_MS` | `250` | Minimum gap between page requests (raised to robots.txt `Crawl-delay`, max 10 s). |
| `DEFAULT_RENDER_JS` | `true` | Render pages in headless Chromium. |
| `MAX_PAGES_LIMIT` / `MAX_DEPTH_LIMIT` / `MAX_CONCURRENCY_LIMIT` | `2000` / `20` / `8` | Hard caps for per-crawl overrides. |
| `REQUEST_TIMEOUT_MS` | `15000` | Timeout per request. |
| `MAX_RETRIES` | `2` | Retries for timeouts, network errors, 429 and 5xx. |
| `MAX_REDIRECTS` | `5` | Redirect hops per request (each re-validated). |
| `MAX_RESPONSE_BYTES` | `5242880` | Response size cap. |
| `RENDER_WAIT_MS` | `4000` | Max time to wait for network idle after a page loads. |
| `USER_AGENT` | `CrawlFinderBot/1.0` | Sent with every request and matched against robots.txt. |
| `MAX_CONCURRENT_JOBS` | `3` | Crawls running at once. |
| `JOB_TTL_MINUTES` | `60` | How long finished results stay in memory. |
| `JOB_TIMEOUT_MINUTES` | `30` | Hard stop for a single crawl. |
| `MAX_RESULTS` / `MAX_MATCHES_PER_PAGE` | `20000` / `500` | Memory caps for results. |

## Security notes

* Only `http` and `https`, no embedded credentials.
* Every request (including each redirect hop and every script/XHR the headless browser loads) is made by one guarded client that resolves DNS itself, rejects loopback, private, link-local, CGNAT, multicast, reserved, IPv4-mapped and NAT64 forms, and connects to the exact address it validated, closing the DNS-rebinding gap. Chromium never makes its own network connections.
* The crawler only sends `GET`. In the browser, non-GET requests, script-triggered navigations, pop-ups, downloads, service workers and WebSockets are blocked; dialogs are dismissed.
* Login walls, 401/403, CAPTCHAs and paywalls are reported as failures; nothing tries to get past them.
* HTML snippets are displayed as text, never injected into the page. CSV export neutralises spreadsheet formulas.
* The API has no authentication. Run it on a trusted network or behind your own auth if you expose it.
* Outbound requests do not use `HTTP(S)_PROXY`. If your network requires a proxy for outbound traffic, crawling public sites will fail until proxy support is added.

## API

| Method | Path | |
| --- | --- | --- |
| `POST` | `/api/crawls` | `{ url, query, mode?, options? }` → `{ id, mode, explanation, … }` |
| `GET` | `/api/crawls/:id` | Full snapshot |
| `GET` | `/api/crawls/:id/events` | SSE: `snapshot`, `page`, `results`, `stats`, `log`, `job`, `done` |
| `POST` | `/api/crawls/:id/stop` | Stop a crawl |
| `GET` | `/api/crawls/:id/export?format=json\|csv` | Download results |
| `POST` | `/api/crawls/preview` | How a query will be interpreted |
| `GET` | `/api/health`, `/api/config` | Health, defaults and limits |

## Project structure

```
server/         Express + TypeScript API and crawler (src/crawler/*)
client/         React + TypeScript + Tailwind + Lucide frontend (Vite)
sample-site/    Local multi-level test site and external decoy
spec.md, architecture.md, tasks.md
```
