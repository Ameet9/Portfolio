import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
// Load .env from the repository root (one level above server/).
dotenv.config({ path: path.resolve(here, '../../.env'), quiet: true });

function int(name: string, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

export interface Config {
  port: number;
  corsOrigin: string;
  allowPrivateTargets: boolean;
  defaults: { maxPages: number; maxDepth: number; concurrency: number; delayMs: number; renderJs: boolean };
  limits: { maxPages: number; maxDepth: number; concurrency: number };
  requestTimeoutMs: number;
  maxRetries: number;
  maxRedirects: number;
  maxResponseBytes: number;
  renderWaitMs: number;
  userAgent: string;
  maxConcurrentJobs: number;
  jobTtlMs: number;
  jobTimeoutMs: number;
  maxResults: number;
  maxMatchesPerPage: number;
}

export function loadConfig(): Config {
  const limits = {
    maxPages: int('MAX_PAGES_LIMIT', 2000, 1, 100000),
    maxDepth: int('MAX_DEPTH_LIMIT', 20, 0, 100),
    concurrency: int('MAX_CONCURRENCY_LIMIT', 8, 1, 32),
  };
  return {
    port: int('PORT', 4000, 1, 65535),
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    allowPrivateTargets: bool('ALLOW_PRIVATE_TARGETS', false),
    defaults: {
      maxPages: Math.min(limits.maxPages, int('DEFAULT_MAX_PAGES', 200, 1)),
      maxDepth: Math.min(limits.maxDepth, int('DEFAULT_MAX_DEPTH', 6, 0)),
      concurrency: Math.min(limits.concurrency, int('DEFAULT_CONCURRENCY', 3, 1)),
      delayMs: int('DEFAULT_DELAY_MS', 250, 0, 10000),
      renderJs: bool('DEFAULT_RENDER_JS', true),
    },
    limits,
    requestTimeoutMs: int('REQUEST_TIMEOUT_MS', 15000, 1000, 120000),
    maxRetries: int('MAX_RETRIES', 2, 0, 5),
    maxRedirects: int('MAX_REDIRECTS', 5, 0, 10),
    maxResponseBytes: int('MAX_RESPONSE_BYTES', 5 * 1024 * 1024, 64 * 1024, 50 * 1024 * 1024),
    renderWaitMs: int('RENDER_WAIT_MS', 4000, 0, 30000),
    userAgent: process.env.USER_AGENT?.trim() || 'CrawlFinderBot/1.0',
    maxConcurrentJobs: int('MAX_CONCURRENT_JOBS', 3, 1, 50),
    jobTtlMs: int('JOB_TTL_MINUTES', 60, 1, 24 * 60) * 60_000,
    jobTimeoutMs: int('JOB_TIMEOUT_MINUTES', 30, 1, 24 * 60) * 60_000,
    maxResults: int('MAX_RESULTS', 20000, 100, 500000),
    maxMatchesPerPage: int('MAX_MATCHES_PER_PAGE', 500, 1, 10000),
  };
}

export const config: Config = loadConfig();
