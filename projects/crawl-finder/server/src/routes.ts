import { Router, type Request, type Response } from 'express';
import type { Config } from './config.js';
import { resolveQuery } from './crawler/extract.js';
import { BlockedError } from './crawler/ssrf.js';
import type { CrawlEvent } from './crawler/CrawlJob.js';
import { resultsToCsv, snapshotToJson } from './export.js';
import { JobManager, TooManyJobsError } from './jobs.js';
import { isPlaywrightAvailable } from './crawler/renderer.js';
import type { SearchMode } from './types.js';
import { BadRequest, MODES, parseCrawlRequest, precheckHost } from './validate.js';
import { loadOnlineSettings, onlineInfo, startOnlineCrawl, type OnlineSettings } from './online.js';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebStream } from 'node:stream/web';

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
}

export function createRouter(cfg: Config, jobs: JobManager, online: OnlineSettings = loadOnlineSettings()): Router {
  const router = Router();

  // Online mode: the same stateless, streaming endpoint the hosted site uses
  // (apps/portfolio/api/crawl.ts). Lets the portfolio page talk to a local server.
  router.get('/crawl', (_req, res) => {
    res.json(onlineInfo(online));
  });

  router.post('/crawl', async (req: Request, res: Response) => {
    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) ac.abort();
    });
    const result = await startOnlineCrawl(
      { body: req.body, clientIp: req.ip ?? 'local', signal: ac.signal },
      online,
      { allowPrivateTargets: cfg.allowPrivateTargets },
    );
    if (result.kind === 'error') {
      if (result.headers) res.set(result.headers);
      return sendError(res, result.status, result.error);
    }
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    Readable.fromWeb(result.stream as unknown as NodeWebStream<Uint8Array>).pipe(res);
  });

  router.get('/health', async (_req, res) => {
    res.json({ ok: true, playwright: await isPlaywrightAvailable(), allowPrivateTargets: cfg.allowPrivateTargets });
  });

  router.get('/config', (_req, res) => {
    res.json({ defaults: cfg.defaults, limits: cfg.limits });
  });

  router.post('/crawls', async (req: Request, res: Response) => {
    try {
      const { startUrl, resolved, mode, options } = parseCrawlRequest(req.body, cfg);
      await precheckHost(startUrl, cfg.allowPrivateTargets);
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
