import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { loadConfig, type Config } from '../src/config.js';
import { JobManager } from '../src/jobs.js';
import { createApp } from '../src/index.js';
import { closeBrowser } from '../src/crawler/renderer.js';
import type { CrawlSnapshot } from '../src/types.js';
import { startSampleSites, type SampleSites } from '../../sample-site/server.js';

let sites: SampleSites;
let api: Server;
let base: string;
let cfg: Config;

before(async () => {
  sites = await startSampleSites(5155, 5156);
  cfg = { ...loadConfig(), allowPrivateTargets: true, requestTimeoutMs: 5000, renderWaitMs: 1500, maxRetries: 2, corsOrigin: '' };
  const jobs = new JobManager(cfg);
  api = createApp(cfg, jobs).listen(0);
  base = `http://localhost:${(api.address() as AddressInfo).port}/api`;
});

after(async () => {
  api.closeAllConnections();
  api.close();
  await sites.close();
  await closeBrowser();
});

async function startCrawl(body: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(`${base}/crawls`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

/** Follows the SSE stream until `done`, returning event counts and the final snapshot. */
async function follow(id: string): Promise<{ events: Record<string, number>; snap: CrawlSnapshot; progressive: boolean }> {
  const res = await fetch(`${base}/crawls/${id}/events`);
  assert.equal(res.headers.get('content-type')?.startsWith('text/event-stream'), true);
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const events: Record<string, number> = {};
  let resultsBeforeDone = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    let finished = false;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = /^event: (.+)$/m.exec(frame)?.[1];
      if (!ev) continue;
      events[ev] = (events[ev] ?? 0) + 1;
      if (ev === 'results') resultsBeforeDone = true;
      if (ev === 'done') finished = true;
    }
    if (finished) break;
  }
  await reader.cancel();
  const snap = (await (await fetch(`${base}/crawls/${id}`)).json()) as CrawlSnapshot;
  return { events, snap, progressive: resultsBeforeDone };
}

function pathsWith(snap: CrawlSnapshot, status: string): string[] {
  return snap.pages
    .filter((p) => p.status === status)
    .map((p) => {
      const u = new URL(p.url);
      return u.pathname + u.search;
    })
    .sort();
}

const STATIC_DONE = [
  '/', '/about', '/about/company', '/about/team', '/blog', '/blog/post1', '/blog/post2', '/broken', '/flaky',
  '/pricing', '/products', '/products/category1', '/products/category1/item-1', '/products/category2', '/spa', '/tracking?a=1&b=2',
].sort();

test('static crawl: BFS completeness, no external hits, dedup, robots, unsafe routes, failures', async () => {
  sites.hits.clear();
  const { status, json } = await startCrawl({ url: sites.url, query: 'img', options: { renderJs: false, delayMs: 60, concurrency: 3 } });
  assert.equal(status, 201, JSON.stringify(json));
  assert.equal(json.mode, 'tag');
  const { events, snap, progressive } = await follow(json.id as string);

  assert.equal(snap.job.status, 'completed', snap.job.error);
  assert.deepEqual(pathsWith(snap, 'done'), STATIC_DONE);
  assert.deepEqual(pathsWith(snap, 'failed'), ['/error500', '/missing']);
  const skipped = Object.fromEntries(snap.pages.filter((p) => p.status === 'skipped').map((p) => [new URL(p.url).pathname + new URL(p.url).search, p.reason]));
  assert.equal(skipped['/private/secret'], 'blocked by robots.txt');
  assert.equal(skipped['/logout'], 'state-changing or login route');
  assert.equal(skipped['/cart'], 'state-changing or login route');
  assert.equal(skipped['/login'], 'state-changing or login route');
  assert.equal(skipped['/products?add-to-cart=12'], 'state-changing or login route');
  assert.equal(skipped['/files/brochure.pdf'], 'non-html file');
  assert.match(skipped['/redirect-me'], /already in the crawl/);
  assert.match(skipped['/redirect-external'], /off-site/);

  // External sites are never contacted (including the off-site redirect target).
  assert.equal(sites.externalHits.size, 0, JSON.stringify(Object.fromEntries(sites.externalHits)));
  // Forbidden routes were never requested.
  for (const p of ['/private/secret', '/logout', '/cart', '/login', '/files/brochure.pdf']) assert.equal(sites.hits.get(p), undefined, p);
  // Each page requested exactly once (flaky retried once, 500 retried up to MAX_RETRIES).
  for (const [p, count] of sites.hits) {
    if (p === '/flaky') assert.equal(count, 2);
    else if (p === '/error500') assert.equal(count, 1 + cfg.maxRetries);
    else assert.equal(count, 1, `${p} requested ${count} times`);
  }
  assert.equal(sites.hits.get('/about'), 1); // /about/, ?utm, #team all deduplicated
  assert.equal(sites.hits.get('/index.html'), undefined);

  // BFS order: depths are non-decreasing in the order pages were dequeued/discovered.
  const depths = snap.pages.filter((p) => p.status !== 'skipped').map((p) => p.depth);
  for (let i = 1; i < depths.length; i++) assert.ok(depths[i] >= depths[i - 1], `BFS order broken: ${depths}`);
  assert.equal(snap.pages.find((p) => p.url.endsWith('/products/category1/item-1'))?.depth, 3);

  // Extraction: images from the homepage, including lazy, broken and picture images.
  const home = snap.results.filter((r) => new URL(r.pageUrl).pathname === '/');
  assert.equal(home.length, 5);
  assert.ok(home.some((r) => String(r.details.previewUrl).endsWith('/img/lazy-photo.jpg')));
  assert.ok(home.some((r) => r.details.broken === true));
  assert.ok(home.some((r) => r.details.missingAlt === true));
  // Stats & progress
  assert.equal(snap.stats.crawled, STATIC_DONE.length);
  assert.equal(snap.stats.failed, 2);
  assert.ok(snap.stats.externalLinksIgnored >= 3);
  assert.ok(events.page > 10 && events.stats > 10 && events.results >= 1, JSON.stringify(events));
  assert.ok(progressive, 'results should stream before the crawl finishes');
});

test('rendered crawl: JavaScript-only links and content are found, POSTs are blocked', async () => {
  sites.hits.clear();
  const { status, json } = await startCrawl({ url: sites.url, query: '.product-card', options: { renderJs: true, delayMs: 0, concurrency: 3 } });
  assert.equal(status, 201);
  assert.equal(json.mode, 'selector');
  const { snap } = await follow(json.id as string);
  assert.equal(snap.job.status, 'completed', snap.job.error);
  assert.equal(snap.job.renderer, 'playwright', snap.job.warnings.join('; '));
  const done = pathsWith(snap, 'done');
  assert.ok(done.includes('/spa/hidden-page'), 'link rendered by JS must be crawled');
  assert.ok(done.includes('/spa/from-api'), 'link built from fetched JSON must be crawled');
  assert.deepEqual(done, [...STATIC_DONE, '/spa/from-api', '/spa/hidden-page'].sort());
  const skus = snap.results.map((r) => (r.details.attributes as Record<string, string>)['data-sku']).sort();
  assert.deepEqual(skus, ['C1-A', 'C1-B', 'C1-C', 'C2-A', 'JS-1', 'P1', 'P2']);
  assert.equal(sites.externalHits.size, 0, JSON.stringify(Object.fromEntries(sites.externalHits)));
  assert.equal(sites.hits.get('POST /api/track'), undefined, 'state-changing POST from page JS must be blocked');
  assert.equal(sites.hits.get('/static/spa.js'), 1);
  // Main documents are fetched once (renderer reuses the fetched HTML).
  assert.equal(sites.hits.get('/spa'), 1);
});

test('text and metadata searches', async () => {
  const t = await startCrawl({ url: sites.url, query: 'pricing', options: { renderJs: true, delayMs: 0 } });
  const { snap } = await follow(t.json.id as string);
  assert.equal(snap.job.mode, 'text');
  const byPage = new Map<string, number>();
  for (const r of snap.results) byPage.set(new URL(r.pageUrl).pathname, (byPage.get(new URL(r.pageUrl).pathname) ?? 0) + 1);
  assert.equal(byPage.get('/pricing'), 4); // title + h1 + 2 paragraphs
  assert.equal(byPage.get('/'), 1);
  assert.equal(byPage.get('/products/category1/item-1'), 1);
  assert.equal(byPage.get('/spa'), 1); // only present after JS runs
  const item = snap.results.find((r) => r.pageUrl.endsWith('item-1'))!;
  assert.match(String(item.details.context), /Item pricing starts at \$5 per month/);

  const m = await startCrawl({ url: sites.url, query: 'meta', options: { renderJs: false, delayMs: 0 } });
  const meta = (await follow(m.json.id as string)).snap;
  const homeMeta = meta.results.find((r) => new URL(r.pageUrl).pathname === '/')!;
  assert.equal(homeMeta.details.description, 'Acme home page description');
  assert.equal(homeMeta.details.canonical, `${sites.url}/`);
  assert.equal((homeMeta.details.openGraph as Record<string, string>)['og:title'], 'Acme — Home');
  assert.equal(homeMeta.details.robots, 'index,follow');
  assert.equal(meta.results.length, meta.stats.crawled);
});

test('limits, stop, export and validation', async () => {
  const lim = await startCrawl({ url: sites.url, query: 'h1', options: { renderJs: false, maxPages: 3, delayMs: 0, concurrency: 1 } });
  const s1 = (await follow(lim.json.id as string)).snap;
  assert.equal(s1.stats.crawled, 3);
  assert.ok(s1.pages.some((p) => p.reason === 'not visited: page limit reached'));

  const depth = await startCrawl({ url: sites.url, query: 'h1', options: { renderJs: false, maxDepth: 1, delayMs: 0 } });
  const s2 = (await follow(depth.json.id as string)).snap;
  assert.ok(s2.pages.filter((p) => p.status === 'done').every((p) => p.depth <= 1));
  assert.ok(s2.pages.some((p) => p.reason?.startsWith('beyond max depth')));

  const slow = await startCrawl({ url: sites.url, query: 'a', options: { renderJs: false, delayMs: 400, concurrency: 1 } });
  await new Promise((r) => setTimeout(r, 700));
  const stop = await fetch(`${base}/crawls/${slow.json.id}/stop`, { method: 'POST' });
  assert.equal(stop.status, 200);
  const s3 = (await follow(slow.json.id as string)).snap;
  assert.equal(s3.job.status, 'stopped');
  assert.ok(s3.stats.crawled < STATIC_DONE.length);

  const csv = await fetch(`${base}/crawls/${lim.json.id}/export?format=csv`);
  assert.match(csv.headers.get('content-type') ?? '', /text\/csv/);
  const text = await csv.text();
  assert.match(text, /page_url,page_title/);
  const json = (await (await fetch(`${base}/crawls/${lim.json.id}/export?format=json`)).json()) as { results: unknown[] };
  assert.equal(json.results.length, s1.results.length);

  // validation & SSRF
  assert.equal((await startCrawl({ url: 'ftp://x.com', query: 'img' })).status, 400);
  assert.equal((await startCrawl({ url: sites.url, query: '' })).status, 400);
  assert.equal((await startCrawl({ url: sites.url, query: 'div[', mode: 'selector' })).status, 400);
  assert.equal((await startCrawl({ url: 'http://169.254.169.254/latest/meta-data', query: 'img' })).status, 400);
});

test('private targets are refused when the opt-in flag is off', async () => {
  const strictCfg: Config = { ...cfg, allowPrivateTargets: false };
  const strictApi = createApp(strictCfg, new JobManager(strictCfg)).listen(0);
  try {
    const url = `http://localhost:${(strictApi.address() as AddressInfo).port}/api/crawls`;
    for (const target of [sites.url, 'http://127.0.0.1:5155', 'http://10.0.0.1', 'http://[::1]:5155']) {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: target, query: 'img' }) });
      const body = (await res.json()) as { error: string };
      assert.equal(res.status, 400, target);
      assert.match(body.error, /blocked|not allowed|private|internal/i);
    }
  } finally {
    strictApi.close();
  }
});
