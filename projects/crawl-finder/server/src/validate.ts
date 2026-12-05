import dns from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import type { Config } from './config.js';
import { resolveQuery, type ResolvedQuery } from './crawler/extract.js';
import { assertAllowedAddress, assertAllowedUrl } from './crawler/ssrf.js';
import { parseStartUrl } from './crawler/urlPolicy.js';
import type { CrawlOptions, SearchMode } from './types.js';

export const MODES: SearchMode[] = ['auto', 'tag', 'text', 'selector', 'meta'];

/** A request problem the person can fix; its message is safe to show. */
export class BadRequest extends Error {}

type LimitsConfig = Pick<Config, 'defaults' | 'limits' | 'allowPrivateTargets'>;

function clampInt(v: unknown, fallback: number, min: number, max: number, name: string): number {
  if (v === undefined || v === null || v === '') return fallback;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) throw new BadRequest(`${name} must be a number.`);
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function parseOptions(raw: unknown, cfg: LimitsConfig, minDelayMs = 0): CrawlOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    maxPages: clampInt(o.maxPages, cfg.defaults.maxPages, 1, cfg.limits.maxPages, 'Max pages'),
    maxDepth: clampInt(o.maxDepth, cfg.defaults.maxDepth, 0, cfg.limits.maxDepth, 'Max depth'),
    concurrency: clampInt(o.concurrency, cfg.defaults.concurrency, 1, cfg.limits.concurrency, 'Concurrency'),
    delayMs: clampInt(o.delayMs, Math.max(minDelayMs, cfg.defaults.delayMs), minDelayMs, 10_000, 'Delay'),
    renderJs: typeof o.renderJs === 'boolean' ? o.renderJs : cfg.defaults.renderJs,
    ignoreQuery: o.ignoreQuery === true,
    includeSubdomains: o.includeSubdomains === true,
  };
}

/** Resolve the start host now so the person gets an immediate, readable error. */
export async function precheckHost(url: URL, allowPrivate: boolean): Promise<void> {
  const policy = { allowPrivate };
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

export interface ParsedCrawlRequest {
  startUrl: URL;
  resolved: ResolvedQuery;
  mode: SearchMode;
  options: CrawlOptions;
}

/** Validate a `{ url, query, mode?, options? }` body. Throws BadRequest. */
export function parseCrawlRequest(rawBody: unknown, cfg: LimitsConfig, minDelayMs = 0): ParsedCrawlRequest {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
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
  let resolved: ResolvedQuery;
  try {
    resolved = resolveQuery(body.query, mode);
  } catch (e) {
    throw new BadRequest((e as Error).message);
  }
  return { startUrl, resolved, mode, options: parseOptions(body.options, cfg, minDelayMs) };
}
