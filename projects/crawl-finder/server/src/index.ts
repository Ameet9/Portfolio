import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { config, type Config } from './config.js';
import { JobManager } from './jobs.js';
import { createRouter } from './routes.js';
import { closeBrowser } from './crawler/renderer.js';

export function createApp(cfg: Config, jobs: JobManager) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  if (cfg.corsOrigin) app.use('/api', cors({ origin: cfg.corsOrigin.split(',').map((s) => s.trim()) }));
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', createRouter(cfg, jobs));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // Serve the built frontend in production (single port).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(here, '../../client/dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
    console.error(err);
    res.status(500).json({ error: 'Unexpected server error.' });
  });
  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const jobs = new JobManager(config);
  const app = createApp(config, jobs);
  const server = app.listen(config.port, () => {
    console.log(`Crawl Finder API listening on http://localhost:${config.port}`);
    if (config.allowPrivateTargets) console.warn('⚠  ALLOW_PRIVATE_TARGETS=true — local/private addresses can be crawled. Use for local testing only.');
  });
  const shutdown = async () => {
    jobs.stopAll();
    server.close();
    await closeBrowser();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
