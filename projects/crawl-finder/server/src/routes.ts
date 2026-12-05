import dns from 'node:dns/promises';
import { Router, type Request, type Response } from 'express';
import type { Config } from './config.js';
import { resolveQuery } from './crawler/extract.js';
import { assertAllowedAddress, assertAllowedUrl, BlockedError } from './crawler/ssrf.js';
import { parseStartUrl } from './crawler/urlPolicy.js';
import type { CrawlEvent } from './crawler/CrawlJob.js';
import { resultsToCsv, snapshotToJson } from './export.js';
import { JobManager, TooManyJobsError } from './jobs.js';
import { isPlaywrightAvailable } from './crawler/renderer.js';
import type { CrawlOptions, SearchMode } from './types.js';
import ipaddr from 'ipaddr.js';

const MODES: SearchMode[] = ['auto', 'tag', 'text', 'selector', 'meta'];

class BadRequest extends Error {}

function clampInt(v: unknown, fallback: number, min: number, max: number, name: string): number {
  if (v === undefined || v === null || v === '') return fallback;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) throw new BadRequest(`${name} must be a number.`);
  return Math.min(max, Math.max(min, Math.round(n)));
}

function parseOptions(raw: unknown, cfg: Config): CrawlOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    maxPages: clampInt(o.maxPages, cfg.defaults.maxPages, 1, cfg.limits.maxPages, 'Max pages'),
    maxDepth: clampInt(o.maxDepth, cfg.defaults.maxDepth, 0, cfg.limits.maxDepth, 'Max depth'),
    concurrency: clampInt(o.concurrency, cfg.defaults.concurrency, 1, cfg.limits.concurrency, 'Concurrency'),
    delayMs: clampInt(o.delayMs, cfg.defaults.delayMs, 0, 10_000, 'Delay'),
    renderJs: typeof o.renderJs === 'boolean' ? o.renderJs : cfg.defaults.renderJs,
    ignoreQuery: o.ignoreQuery === true,
    includeSubdomains: o.includeSubdomains === true,
  };
}

/** Resolve the start host now so the person gets an immediate, readable error. */
async function precheckHost(url: URL, cfg: Config): Promise<void> {
  const policy = { allowPrivate: cfg.allowPrivateTargets };
  assertAllowedUrl(url, policy);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host)) return;
  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    throw new BadRequest(
      code === 'ENOTFOUND' ? `The domain “${host}” could not be found. Check the spelling.` : `Could not resolve “${host}” (${code ?? 'DNS error'}).`,
    );
  }
  for (const a of addresses) assertAllowedAddress(a.address, policy);
}

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
}

export function createRouter(cfg: Config, jobs: JobManager): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    res.json({ ok: true, playwright: await isPlaywrightAvailable(), allowPrivateTargets: cfg.allowPrivateTargets });
  });

  router.get('/config', (_req, res) => {
    res.json({ defaults: cfg.defaults, limits: cfg.limits });
  });

  router.post('/crawls', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.url !== 'string') throw new BadRequest('Please enter a website URL.');
      if (typeof body.query !== 'string') throw new BadRequest('Please enter something to search for.');
      const mode = (body.mode ?? 'auto') as SearchMode;
      if (!MODES.includes(mode)) throw new BadRequest(`Unknown search mode “${String(body.mode)}”.`);
      let startUrl: URL;
      try {
        startUrl = parseStartUrl(body.url);
      } catch (e) {
        throw new BadRequest((e as Error).message);
      }
      let resolved;
      try {
        resolved = resolveQuery(body.query, mode);
      } catch (e) {
        throw new BadRequest((e as Error).message);
      }
      const options = parseOptions(body.options, cfg);
      await precheckHost(startUrl, cfg);
      const job = jobs.create(startUrl, resolved, mode, options);
      res.status(201).json({ id: job.id, mode: resolved.mode, query: resolved.query, explanation: resolved.explanation, startUrl: startUrl.toString(), options });
    } catch (err) {
      if (err instanceof BadRequest || err instanceof BlockedError) return sendError(res, 400, err.message);
      if (err instanceof TooManyJobsError) return sendError(res, 429, err.message);
      console.error(err);
      sendError(res, 500, 'Something went wrong while starting the crawl.');
    }
  });

  router.post('/crawls/preview', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    try {
      const r = resolveQuery(String(body.query ?? ''), (MODES.includes(body.mode as SearchMode) ? body.mode : 'auto') as SearchMode);
      res.json(r);
    } catch (e) {
      sendError(res, 400, (e as Error).message);
    }
  });

  router.get('/crawls/:id', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return sendError(res, 404, 'Crawl not found. It may have expired.');
    res.json(job.snapshot());
  });

  router.post('/crawls/:id/stop', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return sendError(res, 404, 'Crawl not found. It may have expired.');
    job.stop();
    res.json({ ok: true, status: job.status });
  });

  router.get('/crawls/:id/events', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return sendError(res, 404, 'Crawl not found. It may have expired.');
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const send = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    res.write('retry: 2000\n\n');
    send('snapshot', job.snapshot());
    if (job.isFinished) {
      const s = job.snapshot();
      send('done', { job: s.job, stats: s.stats });
    }
    const onEvent = (e: CrawlEvent) => send(e.type, e.data);
    job.on('event', onEvent);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000);
    req.on('close', () => {
      clearInterval(heartbeat);
      job.off('event', onEvent);
    });
  });

  router.get('/crawls/:id/export', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return sendError(res, 404, 'Crawl not found. It may have expired.');
    const format = String(req.query.format ?? 'json').toLowerCase();
    const host = new URL(job.info.startUrl).hostname.replace(/[^a-z0-9.-]/gi, '_');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="crawl-${host}-${stamp}.csv"`);
      return res.send(resultsToCsv(job.getResults()));
    }
    if (format !== 'json') return sendError(res, 400, 'Format must be json or csv.');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="crawl-${host}-${stamp}.json"`);
    res.send(snapshotToJson(job.snapshot()));
  });

  return router;
}
