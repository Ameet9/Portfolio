// ─── Crawl Finder showcase ────────────────────────────────────────────────────
// Source lives in projects/crawl-finder (README, spec, architecture, tests).
// The live demo calls the streaming API in apps/portfolio/api/crawl.ts.
import CrawlRunner from '../components/crawl/CrawlRunner';

const stack = [
  'TypeScript',
  'Node.js',
  'Express 5',
  'Playwright',
  'Cheerio',
  'Server-Sent Events',
  'Vercel Functions',
  'React 19',
  'Vite',
  'Tailwind CSS',
];

const features = [
  {
    title: 'Breadth-first, same-domain crawler',
    body: 'Starts at the homepage and follows internal links level by level, including links that only appear after JavaScript runs (headless Chromium via Playwright). External sites are never requested.',
  },
  {
    title: 'Four search modes',
    body: 'HTML tag (img, a, h1…), text (pricing), CSS selector (.product-card) and metadata (meta). Auto mode works out which one you mean.',
  },
  {
    title: 'Live progress',
    body: 'Results stream in over Server-Sent Events while the crawl runs. A reconnect replays a full snapshot, so state stays consistent. Stop at any time.',
  },
  {
    title: 'Results dashboard',
    body: 'Stats, a filterable and sortable results table with expandable details, copy, open page and view HTML, an image gallery, a per-page status list, and JSON/CSV export.',
  },
];

const pipeline = [
  { name: 'BFS queue + worker pool', detail: 'Configurable concurrency, page and depth limits, rate limiter honouring robots.txt Crawl-delay.' },
  { name: 'PageFetcher + Renderer', detail: 'Static fetch or pooled Playwright rendering, with retries for timeouts, 429 and 5xx.' },
  { name: 'SafeHttpClient', detail: 'Every request, redirect hop and browser sub-request goes through one guarded client with pinned DNS.' },
  { name: 'UrlPolicy', detail: 'Normalisation, same-site rules, duplicate detection, skip rules and crawler-trap protection.' },
  { name: 'Extractor', detail: 'Cheerio-based tag, text, selector and metadata matchers, each result tagged with its page URL.' },
  { name: 'JobManager', detail: 'In-memory jobs with TTL, timeouts and a cap on concurrent crawls.' },
  { name: 'Online mode', detail: 'A stateless endpoint for serverless hosts: one request runs one crawl and streams NDJSON, with public-safe limits and per-IP rate limiting.' },
];

const security = [
  'SSRF protection: rejects loopback, private, link-local, CGNAT, multicast, reserved, IPv4-mapped and NAT64 addresses, and connects to the exact IP it validated (closes the DNS-rebinding gap).',
  'GET only. In the browser, non-GET requests, script navigations, pop-ups, downloads, service workers and WebSockets are blocked.',
  'robots.txt respected; login, logout, cart, checkout, admin and similar state-changing routes are never requested.',
  'HTML snippets are rendered as escaped text, never injected. CSV export neutralises spreadsheet formulas.',
];

const testing = [
  'Every reachable internal page is crawled in BFS order, including pages linked only from JavaScript-rendered content.',
  'A decoy external server receives zero requests, even through an off-site redirect.',
  'Duplicate URL forms (trailing slash, fragment, utm_*, index.html, query order) are fetched exactly once.',
  'robots.txt-blocked pages, login/cart routes and PDFs are never requested; a POST fired by page JavaScript is blocked.',
  '404/500 pages are reported as failed, a 503 is retried and succeeds, and the crawl carries on.',
  'Private, loopback and cloud metadata targets are refused when the opt-in flag is off.',
];

const api = [
  { method: 'POST', path: '/api/crawl', note: 'Online: run a crawl and stream NDJSON until done' },
  { method: 'GET', path: '/api/crawl', note: 'Online: defaults and limits' },
  { method: 'POST', path: '/api/crawls', note: 'Start a crawl' },
  { method: 'GET', path: '/api/crawls/:id', note: 'Full snapshot' },
  { method: 'GET', path: '/api/crawls/:id/events', note: 'SSE stream' },
  { method: 'POST', path: '/api/crawls/:id/stop', note: 'Stop a crawl' },
  { method: 'GET', path: '/api/crawls/:id/export', note: 'JSON or CSV download' },
  { method: 'POST', path: '/api/crawls/preview', note: 'How a query will be interpreted' },
];

const card = 'p-5 rounded-xl border border-gray-200 dark:border-gray-800';

export default function Crawl() {
  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="space-y-4 max-w-3xl">
        <h1 className="text-3xl font-bold">Crawl Finder</h1>
        <p className="text-lg text-gray-700 dark:text-gray-300 leading-relaxed">
          Crawl every internal page of a website and find anything inside it: images, links, headings, any HTML tag,
          CSS selector, text, or page metadata. Each match comes with the exact page URL where it was found.
        </p>
        <div className="flex flex-wrap gap-2">
          {stack.map((tech) => (
            <span
              key={tech}
              className="px-2 py-1 text-xs rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
            >
              {tech}
            </span>
          ))}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">projects/crawl-finder</p>
      </section>

      {/* Live demo */}
      <section className="space-y-4" id="try">
        <h2 className="text-2xl font-bold">Try it online</h2>
        <p className="text-gray-600 dark:text-gray-400 max-w-3xl">
          Enter a public website and what to look for. The crawl runs on the server and results stream in as each page
          is fetched. The online version crawls static HTML (no headless browser) with smaller limits than a local
          install; run it locally for JavaScript rendering and bigger crawls.
        </p>
        <CrawlRunner />
      </section>

      {/* Features */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">What it does</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {features.map((f) => (
            <article key={f.title} className={card}>
              <h3 className="font-semibold mb-2">{f.title}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Architecture */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">How it is built</h2>
        <p className="text-gray-600 dark:text-gray-400 max-w-3xl">
          A React client posts the search, then opens an EventSource to stream progress. The Express server creates a
          CrawlJob (an EventEmitter) per search and runs this pipeline:
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pipeline.map((p) => (
            <article key={p.name} className={`${card} bg-gray-50 dark:bg-gray-800/30`}>
              <h3 className="font-semibold mb-1 font-mono text-sm">{p.name}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">{p.detail}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Security + Testing */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">Safe by default</h2>
          <ul className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
            {security.map((s) => (
              <li key={s} className="flex gap-3">
                <span className="text-blue-500">→</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">Tested end to end</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Unit tests cover URL normalisation, SSRF checks, mode detection, every extractor and CSV safety. Integration
            tests crawl a bundled multi-level sample site through the real HTTP API and SSE stream and verify that:
          </p>
          <ul className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
            {testing.map((t) => (
              <li key={t} className="flex gap-3">
                <span className="text-green-500">✓</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* API */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">API</h2>
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
          <table className="w-full text-sm">
            <tbody>
              {api.map((r) => (
                <tr key={r.method + r.path} className="border-b last:border-0 border-gray-100 dark:border-gray-800">
                  <td className="px-4 py-2 font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 w-20">{r.method}</td>
                  <td className="px-4 py-2 font-mono text-xs">{r.path}</td>
                  <td className="px-4 py-2 text-gray-600 dark:text-gray-400">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Run locally */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Run it locally</h2>
        <pre tabIndex={0} className="p-4 rounded-xl bg-gray-900 text-gray-100 text-xs overflow-x-auto">
          <code>{`cd projects/crawl-finder
npm install
npx playwright install chromium
cp .env.example .env
npm run dev          # client on :5173, API on :4000
npm test             # unit + integration tests

# Use this page's "Try it online" against your local API:
cd apps/portfolio && npm run dev   # proxies /api to :4000`}</code>
        </pre>
      </section>
    </div>
  );
}
