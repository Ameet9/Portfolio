import robotsParser from 'robots-parser';
import { safeGet, type HttpOptions } from './safeHttp.js';

type Robots = ReturnType<typeof robotsParser>;

export interface RobotsInfo {
  isAllowed(url: string): boolean;
  crawlDelayMs: number;
  status: 'found' | 'missing' | 'error';
  note?: string;
}

const MAX_CRAWL_DELAY_MS = 10_000;

/** Fetches and caches robots.txt per origin. */
export class RobotsCache {
  private cache = new Map<string, Promise<RobotsInfo>>();

  constructor(
    private http: Omit<HttpOptions, 'onRedirect'>,
    private userAgent: string,
  ) {}

  get(url: URL): Promise<RobotsInfo> {
    const origin = url.origin;
    let entry = this.cache.get(origin);
    if (!entry) {
      entry = this.load(origin);
      this.cache.set(origin, entry);
    }
    return entry;
  }

  private async load(origin: string): Promise<RobotsInfo> {
    const robotsUrl = `${origin}/robots.txt`;
    const token = this.userAgent.split('/')[0];
    try {
      const res = await safeGet(robotsUrl, { ...this.http, maxBytes: 512 * 1024, headers: { Accept: 'text/plain,*/*' } });
      if (res.status >= 200 && res.status < 300) {
        const robots: Robots = robotsParser(robotsUrl, res.body.toString('utf8'));
        const delay = robots.getCrawlDelay(token) ?? 0;
        return {
          isAllowed: (u) => robots.isAllowed(u, token) !== false,
          crawlDelayMs: Math.min(MAX_CRAWL_DELAY_MS, Math.max(0, delay * 1000)),
          status: 'found',
        };
      }
      if (res.status === 401 || res.status === 403) {
        // Google's guidance: 4xx means "no restrictions". Some crawlers treat 401/403 as full disallow;
        // we follow the conservative interpretation for auth errors.
        return { isAllowed: () => false, crawlDelayMs: 0, status: 'error', note: `robots.txt returned ${res.status}; treating site as disallowed.` };
      }
      if (res.status >= 400 && res.status < 500) {
        return { isAllowed: () => true, crawlDelayMs: 0, status: 'missing' };
      }
      return { isAllowed: () => true, crawlDelayMs: 0, status: 'error', note: `robots.txt returned HTTP ${res.status}; continuing carefully.` };
    } catch (err) {
      return {
        isAllowed: () => true,
        crawlDelayMs: 0,
        status: 'error',
        note: `Could not read robots.txt (${(err as Error).message}); continuing carefully.`,
      };
    }
  }
}
