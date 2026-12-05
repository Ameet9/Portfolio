# Crawl Finder: Specification

Crawl Finder is a small web application that crawls every reachable internal page of one website and finds a piece of information on each page. The person enters a homepage URL and a query (a tag such as `img`, a CSS selector such as `.product-card`, the word `meta`, or free text such as `pricing`), presses **Start crawling**, and watches matches stream in with the exact page URL where each was found.

## 1. Goals

| Priority | Goal |
| --- | --- |
| 1 | **Accuracy**: what we report is what is on the page, including content rendered by JavaScript. |
| 2 | **Completeness**: every page reachable through internal links (up to the configured limits) is visited, using breadth-first search. |
| 3 | **Security**: the server can never be used to reach internal networks (SSRF), never leaves the target domain, never submits forms or changes state. |
| 4 | **Experience**: a calm, modern interface with live progress and a clear results dashboard. |

Non-goals for the MVP: user accounts, a database, scheduled crawls, crawling behind logins, bypassing CAPTCHAs, paywalls or robots.txt.

## 2. User flow

1. **Home screen.** Logo, heading "Find Anything Inside a Website.", subtitle, a URL input, a query input, a search-mode selector (Auto, Tag, Text, CSS selector, Metadata), example chips (`img`, `image`, `h1`, `a`, `meta`, `pricing`, `.product-card`) and a collapsible *Advanced settings* panel (max pages, max depth, concurrency, delay, render JavaScript, ignore query strings, include subdomains). A short "How it works" explainer sits below the form.
2. **Crawling screen.** Progress bar, live statistics (discovered, crawled, matches, failed), the URL currently being visited, the list of discovered pages with status, and results that appear as each page finishes. A **Stop crawling** button ends the crawl and keeps what was found.
3. **Results screen** (the same view once the crawl ends). Stat cards (pages discovered, crawled successfully, total matches, pages without matches, failed pages, duration), a results table with filters and sorting, an image gallery for image searches, a pages tab, and **Export JSON** / **Export CSV**.

## 3. Inputs and validation

| Field | Rules |
| --- | --- |
| URL | Required. A scheme is added when missing (`example.com` → `https://example.com`). Only `http` and `https`. No embedded credentials. Host must resolve to a public IP (unless the local-testing flag is on). |
| Query | Required, 1–200 characters. In selector mode the selector must parse. |
| Mode | `auto` (default), `tag`, `text`, `selector`, `meta`. |
| Limits | maxPages 1–`MAX_PAGES_LIMIT`, maxDepth 0–`MAX_DEPTH_LIMIT`, concurrency 1–`MAX_CONCURRENCY_LIMIT`, delayMs 0–10000. Defaults come from `.env`. |

**Auto mode detection**: `meta` → metadata; a known HTML element name (`img`, `a`, `h1`, `video`, …) → tag; anything starting with `.`, `#`, `[` or containing selector syntax (`>`, `:`, `[`, `.` after a tag, …) → CSS selector; otherwise → text. The words `image`/`images` are treated as `img`, `link`/`links` as `a`. The detected mode is shown in the UI before the crawl starts.

## 4. Crawling behaviour

* **Breadth-first search.** The homepage is depth 0. Links found on a depth-*n* page are queued at depth *n+1*. A FIFO queue guarantees pages are dequeued in BFS order; up to `concurrency` pages are fetched at once.
* **Recursive discovery.** Links are extracted from every successfully crawled page, not only the homepage, including links that only exist after JavaScript runs (pages are rendered in headless Chromium by default).
* **Stop conditions.** The queue is empty, `maxPages` pages have been crawled, the person presses Stop, or the job times out (`JOB_TIMEOUT_MINUTES`).
* **Same domain only.** A URL is internal when its host equals the start host, treating `www.` as equivalent (`example.com` ≡ `www.example.com`). Subdomains are excluded unless *Include subdomains* is on. `http` and `https` on the same host are both allowed. External links are counted but never requested.
* **Normalisation and deduplication.** Lower-case scheme and host, drop default ports, drop fragments, drop trailing slashes (except root), drop `index.html`/`index.htm`, strip tracking parameters (`utm_*`, `gclid`, `fbclid`, `msclkid`, `mc_cid`, `mc_eid`, `_ga`, `ref`, session ids), sort the remaining query parameters, decode safe percent-encoding. Optionally ignore query strings entirely. Every URL is visited at most once, and redirect targets are also marked as visited.
* **Skipped routes.** Paths that look state-changing or irrelevant are never requested: login, logout, sign-in/out, register/sign-up, cart, basket, checkout, account, admin, wp-admin, wp-login, password reset, delete/remove, unsubscribe, add-to-cart, wishlist, oauth/auth callbacks, and query actions such as `?action=delete` or `?add-to-cart=`. Links with `rel="nofollow"` are still followed (they are internal content) but `mailto:`, `tel:`, `javascript:` and `data:` links are ignored.
* **Non-HTML resources.** Links ending in document, media or archive extensions (`.pdf`, `.zip`, `.jpg`, `.mp4`, …) are not crawled. Responses whose `Content-Type` is not HTML are recorded as skipped.
* **Loop and trap detection.** Besides deduplication, URLs longer than 2,000 characters, deeper than 25 path segments, or with a path segment repeated three or more times (`/a/b/a/b/a/b`) are skipped as probable traps.
* **robots.txt.** Fetched once per origin with the crawler's user agent. Disallowed URLs are recorded as *blocked by robots.txt* and never fetched. `Crawl-delay` is honoured (capped at 10 s) when it is larger than the configured delay. If robots.txt cannot be fetched (404) everything is allowed; on a 5xx the crawl proceeds cautiously as allowed and a warning is logged.
* **Politeness.** A global rate limiter spaces page requests by `delayMs`. Timeouts per request (`REQUEST_TIMEOUT_MS`). Temporary failures (network errors, timeouts, 429, 500, 502, 503, 504) are retried up to `MAX_RETRIES` times with exponential back-off, honouring `Retry-After` up to 30 s.
* **Redirects.** Followed manually (max 5 hops). Each hop is checked against the SSRF rules. A page that redirects to another domain is recorded as *redirected off-site* and not crawled.
* **No state changes.** The crawler only issues `GET` requests. In the headless browser all non-GET requests are aborted, forms are never submitted, dialogs are dismissed, pop-ups are closed, downloads, service workers and WebSockets are blocked.
* **Access restrictions are respected.** 401/403 responses, CAPTCHAs and login walls are recorded as failures; nothing tries to get around them.

## 5. Security (SSRF)

Every outbound request, including every redirect hop and every sub-resource the headless browser loads, goes through one guarded HTTP client:

* Scheme must be `http` or `https`; URLs with credentials are rejected.
* The host name is resolved by the server and **every** resolved address must be a public unicast address. Blocked: loopback, private (10/8, 172.16/12, 192.168/16), link-local (169.254/16, including the cloud metadata address 169.254.169.254), carrier-grade NAT, unspecified, multicast, broadcast, reserved/documentation ranges, IPv6 unique-local and link-local, IPv4-mapped and NAT64 forms of any of these. Host names `localhost`, `*.localhost`, `metadata.google.internal` and `*.internal` are rejected outright.
* The connection is made to the exact address that was validated (the resolver result is pinned into the socket), so DNS rebinding cannot swap in a private address after the check.
* Chromium never opens its own network connections: every browser request is intercepted and served through the guarded client.
* `ALLOW_PRIVATE_TARGETS=true` (off by default) permits loopback and private ranges for local testing. Cloud metadata and link-local addresses stay blocked even then.
* Response bodies are capped (`MAX_RESPONSE_BYTES`, default 5 MB).

## 6. Search and extraction

All extraction runs on the final (rendered) HTML with Cheerio.

| Mode | What is returned per match |
| --- | --- |
| **Tag `img`** | Absolute `src`, lazy URLs (`data-src`, `data-lazy-src`, `data-original`, `data-srcset`, `srcset`), best preview URL, alt, title, width, height, loading, parent element (tag, id, classes), whether the image has no usable URL (broken), page URL and title. `<picture><source>` URLs are included. |
| **Tag `a`** | Absolute href, link text, title, rel, target, internal/external flag. |
| **Other tags** | Outer HTML (truncated to 5 KB), text (truncated), attributes. |
| **Text** | Each occurrence (case-insensitive) in visible text and the page title: the matched text, ~120 characters of surrounding context, the containing element (tag plus a short CSS path), page title and URL. Script, style, noscript and template content are ignored. |
| **CSS selector** | Outer HTML, text, attributes, short CSS path. |
| **Metadata** | One record per page: `<title>`, meta description, keywords, canonical, robots, viewport, charset, language, Open Graph tags, Twitter tags, hreflang alternates, other named meta tags. |

Per-page and per-job caps (`MAX_MATCHES_PER_PAGE`, `MAX_RESULTS`) keep memory bounded; when hit, the UI says results were truncated.

## 7. API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/crawls` | Start a crawl. Body `{ url, query, mode?, options? }`. Returns `{ id, mode, startUrl }` or a 400/429 with a readable error. |
| `GET` | `/api/crawls/:id` | Full snapshot (job, stats, pages, results). |
| `GET` | `/api/crawls/:id/events` | Server-Sent Events stream: `snapshot`, `page`, `results`, `stats`, `log`, `done`. |
| `POST` | `/api/crawls/:id/stop` | Stop the crawl. |
| `GET` | `/api/crawls/:id/export?format=json\|csv` | Download results. |
| `GET` | `/api/health` | Liveness and Playwright availability. |

Jobs live in memory and expire after `JOB_TTL_MINUTES`.

## 8. Error handling

Invalid input → 400 with a sentence explaining what to fix. Too many running crawls → 429. A start URL that fails (DNS, blocked, timeout, non-HTML) ends the job with a clear error shown on screen. Per-page failures (timeouts, 4xx/5xx, off-site redirects, robots blocks) are recorded on the page and shown in the Pages tab; they never stop the crawl. If Chromium cannot launch the crawler falls back to static HTML fetching and says so.

## 9. Acceptance criteria

Verified by the automated test suite against a local multi-level sample site:

1. All internal pages reachable through links are crawled, including a page only linked from JavaScript-rendered content.
2. No external URL is ever requested (the sample site's external links point to a second local server whose hit counter must stay at zero).
3. Duplicate forms of a URL (trailing slash, fragment, tracking parameters, `index.html`, redirect targets) are processed once.
4. Extraction returns correct results for `img` (including lazy and broken images), text, selector and `meta` searches.
5. JavaScript-rendered content and links are found when rendering is on.
6. Pages excluded by robots.txt, state-changing routes and non-HTML files are never requested.
7. Failures (404, 500, flaky 503 that succeeds on retry, off-site redirect) are reported without stopping the crawl.
8. Private targets are rejected unless the opt-in flag is set.
9. Progress events stream while the crawl runs, and Stop ends it promptly.
