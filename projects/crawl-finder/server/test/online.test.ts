// Online mode: the stateless streaming endpoint used by the hosted portfolio page.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleOnlineRequest, loadOnlineSettings, originAllowed, resetOnlineLimits, startOnlineCrawl, type OnlineSettings,
} from '../src/online.js';
import { startSampleSites, type SampleSites } from '../../sample-site/server.js';

let sites: SampleSites;
let s: OnlineSettings;

before(async () => {
  sites = await startSampleSites(5255, 5256);
  s = loadOnlineSettings();
  s.minDelayMs = 0;
  s.crawl.defaults.delayMs = 0;
});

after(async () => {
  await sites.close();
});

beforeEach(() => resetOnlineLimits());

async function readLines(stream: ReadableStream<Uint8Array>): Promise<{ type: string; data: any }[]> {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const out: { type: string; data: any }[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) out.push(JSON.parse(line));
    }
  }
  return out;
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://portfolio.example/api/crawl', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', host: 'portfolio.example', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('streams a full static crawl as NDJSON, start to done', async () => {
  sites.externalHits.clear();
  const r = await startOnlineCrawl(
    { body: { url: sites.url, query: 'img', options: { maxPages: 100, maxDepth: 10, renderJs: true } }, clientIp: '1.1.1.1' },
    s,
    { allowPrivateTargets: true },
  );
  assert.equal(r.kind, 'stream');
  if (r.kind !== 'stream') return;
  const lines = await readLines(r.stream);
  assert.equal(lines[0].type, 'start');
  assert.equal(lines[0].data.mode, 'tag');
  // Limits are clamped to the online ceilings and JS rendering is forced off.
  assert.equal(lines[0].data.options.maxPages, s.crawl.limits.maxPages);
  assert.equal(lines[0].data.options.maxDepth, s.crawl.limits.maxDepth);
  assert.equal(lines[0].data.options.renderJs, false);
  const last = lines.at(-1)!;
  assert.equal(last.type, 'done');
  assert.equal(last.data.job.status, 'completed', last.data.job.error);
  assert.equal(last.data.job.renderer, 'static');
  assert.ok(lines.some((l) => l.type === 'results'));
  assert.ok(lines.filter((l) => l.type === 'page').length > 10);
  assert.equal(sites.externalHits.size, 0);
});

test('private and loopback targets are refused (SSRF guard always on)', async () => {
  for (const url of [sites.url, 'http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://10.0.0.1/']) {
    const res = await handleOnlineRequest(post({ url, query: 'img' }), s);
    assert.equal(res.status, 400, url);
    assert.match(((await res.json()) as { error: string }).error, /not allowed|private|blocked|local/i, url);
  }
});

test('rejects bad input, wrong content type, oversized bodies and other methods', async () => {
  assert.equal((await handleOnlineRequest(post({ query: 'img' }), s)).status, 400);
  assert.equal((await handleOnlineRequest(post('{nope'), s)).status, 400);
  assert.equal((await handleOnlineRequest(post({ url: 'https://example.com', query: 'img', pad: 'x'.repeat(9000) }), s)).status, 413);
  assert.equal(
    (await handleOnlineRequest(new Request('https://portfolio.example/api/crawl', { method: 'POST', body: 'url=x' }), s)).status,
    415,
  );
  assert.equal((await handleOnlineRequest(new Request('https://portfolio.example/api/crawl', { method: 'DELETE' }), s)).status, 405);
  const info = await handleOnlineRequest(new Request('https://portfolio.example/api/crawl'), s);
  assert.equal(info.status, 200);
  assert.equal(((await info.json()) as { renderJs: boolean }).renderJs, false);
});

test('only same-site or allow-listed browser origins may start a crawl', async () => {
  assert.equal(originAllowed(null, 'portfolio.example', s), true);
  assert.equal(originAllowed('https://portfolio.example', 'portfolio.example', s), true);
  assert.equal(originAllowed('https://evil.example', 'portfolio.example', s), false);
  const res = await handleOnlineRequest(post({ url: 'https://example.com', query: 'img' }, { origin: 'https://evil.example' }), s);
  assert.equal(res.status, 403);
  const allowed = { ...s, allowedOrigins: ['http://localhost:5173'] };
  assert.equal(originAllowed('http://localhost:5173', 'portfolio.example', allowed), true);
});

test('per-IP limit returns 429 with Retry-After', async () => {
  const limited = { ...s, perIpLimit: 2 };
  const body = { url: sites.url, query: 'h1', options: { maxPages: 1 } };
  for (let i = 0; i < 2; i++) {
    const r = await startOnlineCrawl({ body, clientIp: '9.9.9.9' }, limited, { allowPrivateTargets: true });
    assert.equal(r.kind, 'stream');
    if (r.kind === 'stream') await readLines(r.stream);
  }
  const r = await startOnlineCrawl({ body, clientIp: '9.9.9.9' }, limited, { allowPrivateTargets: true });
  assert.equal(r.kind, 'error');
  if (r.kind === 'error') {
    assert.equal(r.status, 429);
    assert.ok(Number(r.headers?.['Retry-After']) > 0);
  }
  // A different client is unaffected.
  const other = await startOnlineCrawl({ body, clientIp: '8.8.8.8' }, limited, { allowPrivateTargets: true });
  assert.equal(other.kind, 'stream');
  if (other.kind === 'stream') await readLines(other.stream);
});

test('cancelling the stream stops the crawl', async () => {
  const ac = new AbortController();
  const r = await startOnlineCrawl(
    { body: { url: sites.url, query: 'img', options: { delayMs: 400, concurrency: 1 } }, clientIp: '2.2.2.2', signal: ac.signal },
    { ...s, minDelayMs: 400 },
    { allowPrivateTargets: true },
  );
  assert.equal(r.kind, 'stream');
  if (r.kind !== 'stream') return;
  const reader = r.stream.getReader();
  await reader.read(); // start
  ac.abort();
  const dec = new TextDecoder();
  let text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
  }
  const done = text.trim().split('\n').map((l) => JSON.parse(l)).find((l) => l.type === 'done');
  assert.equal(done?.data.job.status, 'stopped');
});
