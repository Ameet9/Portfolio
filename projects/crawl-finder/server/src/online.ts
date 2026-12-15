// ─── Online mode ──────────────────────────────────────────────────────────────
// A stateless, public-facing way to run a crawl: one POST request runs one crawl
// and streams its events back as NDJSON (one JSON object per line) until it ends.
// Nothing is kept between requests, so it runs on serverless hosts (Vercel) as
// well as on the local Express server. Stopping a crawl = aborting the request.
//
// Public use needs tighter limits than a local install, so this mode:
//   * never allows private/loopback targets (SSRF guard always on),
//   * never launches a headless browser (static HTML only),
//   * clamps pages/depth/concurrency, enforces a minimum delay and a time budget,
//   * limits crawls per client IP and crawls running at once per instance,
//   * only accepts browser requests from the same site or an allow-listed origin.

import type { Config } from './config.js';
import { CrawlJob, type CrawlEvent } from './crawler/CrawlJob.js';
import { BlockedError } from './crawler/ssrf.js';
import { BadRequest, parseCrawlRequest, precheckHost } from './validate.js';

function envInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  const n = raw === undefined || raw.trim() === '' ? fallback : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export interface OnlineSettings {
  /** Crawl engine settings (always static, never private targets). */
  crawl: Config;
  minDelayMs: number;
  /** Crawls one client IP may start per window. */
  perIpLimit: number;
  perIpWindowMs: number;
  /** Crawls running at once in this process. */
  maxConcurrent: number;
  /** Extra browser origins allowed to call the API (same-site is always allowed). */
  allowedOrigins: string[];
}

/**
 * Read online settings from CRAWL_ONLINE_* environment variables. Every value is
 * clamped to a hard ceiling so a misconfiguration cannot make the public API unsafe.
 */
export function loadOnlineSettings(): OnlineSettings {
  const timeBudgetS = envInt('CRAWL_ONLINE_TIME_BUDGET_SECONDS', 240, 10, 780);
  const limits = {
    maxPages: envInt('CRAWL_ONLINE_MAX_PAGES', 40, 1, 150),
    maxDepth: envInt('CRAWL_ONLINE_MAX_DEPTH', 4, 0, 8),
    concurrency: envInt('CRAWL_ONLINE_MAX_CONCURRENCY', 3, 1, 4),
  };
  const minDelayMs = envInt('CRAWL_ONLINE_MIN_DELAY_MS', 300, 100, 10_000);
  return {
    crawl: {
      port: 0,
      corsOrigin: '',
      allowPrivateTargets: false,
      defaults: {
        maxPages: Math.min(25, limits.maxPages),
        maxDepth: Math.min(3, limits.maxDepth),
        concurrency: Math.min(2, limits.concurrency),
        delayMs: minDelayMs,
        renderJs: false,
      },
      limits,
      requestTimeoutMs: 10_000,
      maxRetries: 1,
      maxRedirects: 5,
      maxResponseBytes: 2 * 1024 * 1024,
      renderWaitMs: 0,
      userAgent: process.env.USER_AGENT?.trim() || 'CrawlFinderBot/1.0',
      maxConcurrentJobs: 0, // enforced here, not by JobManager
      jobTtlMs: 0,
      jobTimeoutMs: timeBudgetS * 1000,
      maxResults: 1500,
      maxMatchesPerPage: 200,
    },
    minDelayMs,
    perIpLimit: envInt('CRAWL_ONLINE_PER_IP_LIMIT', 5, 1, 100),
    perIpWindowMs: envInt('CRAWL_ONLINE_PER_IP_WINDOW_MINUTES', 10, 1, 24 * 60) * 60_000,
    maxConcurrent: envInt('CRAWL_ONLINE_MAX_JOBS', 4, 1, 20),
    allowedOrigins: (process.env.CRAWL_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean),
  };
}

/** What the page shows before a crawl: defaults and limits of the online mode. */
export function onlineInfo(s: OnlineSettings) {
  return {
    ok: true,
    mode: 'online',
    renderJs: false,
    defaults: s.crawl.defaults,
    limits: { ...s.crawl.limits, minDelayMs: s.minDelayMs, timeBudgetSeconds: s.crawl.jobTimeoutMs / 1000 },
    perIp: { crawls: s.perIpLimit, windowMinutes: s.perIpWindowMs / 60_000 },
  };
}

// ── Abuse limits (per process; best effort on serverless, where instances vary) ──

const ipHits = new Map<string, number[]>();
let running = 0;

function takeIpSlot(ip: string, s: OnlineSettings, now = Date.now()): number | null {
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < s.perIpWindowMs);
  if (recent.length >= s.perIpLimit) {
    ipHits.set(ip, recent);
    return Math.ceil((recent[0] + s.perIpWindowMs - now) / 1000);
  }
  recent.push(now);
  ipHits.set(ip, recent);
  if (ipHits.size > 10_000) {
    for (const [k, v] of ipHits) if (!v.some((t) => now - t < s.perIpWindowMs)) ipHits.delete(k);
  }
  return null;
}

/** Test hook: forget rate-limit state. */
export function resetOnlineLimits() {
  ipHits.clear();
  running = 0;
}

// ── Request handling ──────────────────────────────────────────────────────────

export interface OnlineRequest {
  body: unknown;
  clientIp: string;
  signal?: AbortSignal;
}

export type OnlineResult =
  | { kind: 'error'; status: number; error: string; headers?: Record<string, string> }
  | { kind: 'stream'; stream: ReadableStream<Uint8Array> };

/** Overrides for tests that crawl the local sample site. Never set in production. */
export interface OnlineTestOverrides {
  allowPrivateTargets?: boolean;
}

/**
 * Validate a crawl request, apply abuse limits, and start the crawl. The returned
 * stream emits `{ type, data }` lines: `start`, then the crawl's `page`, `results`,
 * `stats`, `log`, `job` events, and finally `done`. Cancelling the stream stops the crawl.
 */
export async function startOnlineCrawl(req: OnlineRequest, s: OnlineSettings, test: OnlineTestOverrides = {}): Promise<OnlineResult> {
  const cfg: Config = test.allowPrivateTargets ? { ...s.crawl, allowPrivateTargets: true } : s.crawl;
  let parsed;
  try {
    parsed = parseCrawlRequest(req.body, cfg, s.minDelayMs);
    parsed.options.renderJs = false;
    await precheckHost(parsed.startUrl, cfg.allowPrivateTargets);
  } catch (err) {
    if (err instanceof BadRequest || err instanceof BlockedError) return { kind: 'error', status: 400, error: err.message };
    console.error(err);
    return { kind: 'error', status: 500, error: 'Something went wrong while starting the crawl.' };
  }

  if (running >= s.maxConcurrent) {
    return { kind: 'error', status: 503, error: 'The crawler is busy right now. Please try again in a minute.', headers: { 'Retry-After': '30' } };
  }
  const retryAfter = takeIpSlot(req.clientIp, s);
  if (retryAfter !== null) {
    return {
      kind: 'error',
      status: 429,
      error: `You have started ${s.perIpLimit} crawls recently. Please wait about ${Math.max(1, Math.ceil(retryAfter / 60))} minute(s).`,
      headers: { 'Retry-After': String(retryAfter) },
    };
  }

  const { startUrl, resolved, mode, options } = parsed;
  const job = new CrawlJob(startUrl, resolved, mode, options, cfg);
  const enc = new TextEncoder();
  running++;
  let finished = false;
  let ping: ReturnType<typeof setInterval> | undefined;
  let onEvent: ((e: CrawlEvent) => void) | undefined;

  const cleanup = () => {
    if (ping) clearInterval(ping);
    if (onEvent) job.off('event', onEvent);
  };
  const stopForDisconnect = () => {
    if (!finished) job.stop('Crawl stopped: the browser disconnected.');
  };
  req.signal?.addEventListener('abort', stopForDisconnect, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (type: string, data: unknown) => {
        if (finished && type !== 'done') return;
        try {
          controller.enqueue(enc.encode(`${JSON.stringify({ type, data })}\n`));
        } catch {
          // Stream already closed by the client.
        }
      };
      send('start', {
        id: job.id,
        mode: resolved.mode,
        query: resolved.query,
        explanation: resolved.explanation,
        startUrl: startUrl.toString(),
        options,
      });
      onEvent = (e: CrawlEvent) => {
        send(e.type, e.data);
        if (e.type === 'done') {
          finished = true;
          cleanup();
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      };
      job.on('event', onEvent);
      ping = setInterval(() => send('ping', Date.now()), 10_000);
      void job.run().finally(() => {
        running = Math.max(0, running - 1);
        req.signal?.removeEventListener('abort', stopForDisconnect);
      });
    },
    cancel() {
      stopForDisconnect();
      cleanup();
    },
  });
  return { kind: 'stream', stream };
}

// ── Origin policy ─────────────────────────────────────────────────────────────

/**
 * Browser requests must come from the same site or an allow-listed origin.
 * Requests with no Origin header (curl, server-to-server) pass: the IP limits
 * and crawl limits still apply to them.
 */
export function originAllowed(origin: string | null, host: string | null, s: OnlineSettings): boolean {
  if (!origin) return true;
  const o = origin.replace(/\/$/, '');
  if (s.allowedOrigins.includes(o)) return true;
  try {
    return host !== null && new URL(o).host === host;
  } catch {
    return false;
  }
}

/** CORS headers for an allow-listed cross-origin caller (none for same-site). */
export function corsHeaders(origin: string | null, s: OnlineSettings): Record<string, string> {
  if (!origin || !s.allowedOrigins.includes(origin.replace(/\/$/, ''))) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

// ── Web-standard handler (Vercel functions, any fetch-based runtime) ─────────

const MAX_BODY_BYTES = 8 * 1024;

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

/** The client IP as reported by the platform's proxy (Vercel sets x-real-ip / x-forwarded-for). */
export function clientIpFrom(headers: Headers): string {
  return headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function handleOnlineRequest(request: Request, s: OnlineSettings = loadOnlineSettings()): Promise<Response> {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const cors = corsHeaders(origin, s);

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method === 'GET') return json(200, onlineInfo(s), cors);
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' }, { Allow: 'GET, POST, OPTIONS', ...cors });
  if (!originAllowed(origin, host, s)) return json(403, { error: 'This origin may not use the crawler.' });
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
    return json(415, { error: 'Send the crawl request as JSON.' }, cors);
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json(413, { error: 'The request is too large.' }, cors);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: 'The request body is not valid JSON.' }, cors);
  }

  const result = await startOnlineCrawl({ body, clientIp: clientIpFrom(request.headers), signal: request.signal }, s);
  if (result.kind === 'error') return json(result.status, { error: result.error }, { ...(result.headers ?? {}), ...cors });
  return new Response(result.stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
      ...cors,
    },
  });
}
