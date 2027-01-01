import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { Config } from '../config.js';
import type {
  CrawlOptions, CrawlSnapshot, CrawlStats, JobInfo, LogEntry, MatchResult, PageRecord, SearchMode,
} from '../types.js';
import { extractMatches, pageTitle, type ResolvedQuery } from './extract.js';
import { fetchPage, HttpStatusError, NotHtmlError } from './fetchPage.js';
import { extractLinks } from './links.js';
import { parseHtml } from './parseHtml.js';
import { RateLimiter } from './rateLimiter.js';
import { Renderer } from './renderer.js';
import { RobotsCache, type RobotsInfo } from './robots.js';
import { AbortedError, RedirectError, type HttpOptions } from './safeHttp.js';
import { BlockedError } from './ssrf.js';
import { isSameSite, normalizeUrl, skipReason } from './urlPolicy.js';

export type CrawlEvent =
  | { type: 'page'; data: PageRecord }
  | { type: 'results'; data: MatchResult[] }
  | { type: 'stats'; data: CrawlStats }
  | { type: 'log'; data: LogEntry }
  | { type: 'job'; data: JobInfo }
  | { type: 'done'; data: { job: JobInfo; stats: CrawlStats } };

interface QueueItem {
  key: string;
  url: string;
  depth: number;
}

const MAX_LOG = 500;

export class CrawlJob extends EventEmitter {
  readonly id = randomUUID();
  readonly info: JobInfo;
  readonly createdAt = Date.now();
  private stats: CrawlStats;
  private pages = new Map<string, PageRecord>();
  private results: MatchResult[] = [];
  private log: LogEntry[] = [];
  private queue: QueueItem[] = [];
  private seen = new Set<string>();
  private externalLinks = new Set<string>();
  private abort = new AbortController();
  private waiters: (() => void)[] = [];
  private started = 0;
  private inProgress = 0;
  private seq = 0;
  private renderer: Renderer | null = null;
  private robots: RobotsCache;
  private limiter: RateLimiter;
  private http: Omit<HttpOptions, 'onRedirect'>;
  private startHost: URL;

  constructor(
    startUrl: URL,
    private resolved: ResolvedQuery,
    requestedMode: SearchMode,
    private options: CrawlOptions,
    private cfg: Config,
  ) {
    super();
    this.setMaxListeners(100);
    this.startHost = startUrl;
    this.info = {
      id: this.id,
      startUrl: startUrl.toString(),
      query: resolved.query,
      mode: resolved.mode,
      requestedMode,
      options,
      status: 'running',
      renderer: options.renderJs ? 'playwright' : 'static',
      warnings: [],
    };
    this.stats = {
      discovered: 0, queued: 0, inProgress: 0, crawled: 0, failed: 0, skipped: 0, matches: 0,
      pagesWithMatches: 0, pagesWithoutMatches: 0, externalLinksIgnored: 0, currentUrls: [],
      startedAt: Date.now(), durationMs: 0, resultsTruncated: false,
    };
    this.http = {
      policy: { allowPrivate: cfg.allowPrivateTargets },
      timeoutMs: cfg.requestTimeoutMs,
      maxBytes: cfg.maxResponseBytes,
      maxRedirects: cfg.maxRedirects,
      userAgent: cfg.userAgent,
    };
    this.robots = new RobotsCache(this.http, cfg.userAgent);
    this.limiter = new RateLimiter(options.delayMs);
  }

  // ------------------------------------------------------------ public API

  get status() {
    return this.info.status;
  }

  get isFinished() {
    return ['completed', 'stopped', 'failed'].includes(this.info.status);
  }

  stop(reason = 'Crawl stopped by user.') {
    if (this.isFinished || this.info.status === 'stopping') return;
    this.info.status = 'stopping';
    this.addLog('info', reason);
    this.abort.abort();
    this.notify();
    this.emitEvent({ type: 'job', data: this.info });
  }

  snapshot(): CrawlSnapshot {
    return { job: this.info, stats: this.currentStats(), pages: [...this.pages.values()], results: this.results, log: this.log };
  }

  getResults() {
    return this.results;
  }

  async run(): Promise<void> {
    const timeout = setTimeout(() => this.stop('Crawl stopped: the job time limit was reached.'), this.cfg.jobTimeoutMs);
    try {
      this.addLog('info', `Starting crawl of ${this.info.startUrl} — ${this.resolved.explanation}`);
      const robots = await this.robots.get(this.startHost);
      if (robots.note) this.warn(robots.note);
      else if (robots.status === 'found') this.addLog('info', 'robots.txt found and will be respected.');
      else this.addLog('info', 'No robots.txt found; all pages allowed.');
      if (robots.crawlDelayMs > this.limiter.intervalMs) {
        this.limiter.intervalMs = robots.crawlDelayMs;
        this.addLog('info', `Using robots.txt crawl-delay of ${robots.crawlDelayMs / 1000}s.`);
      }

      if (this.options.renderJs) {
        try {
          this.renderer = await Renderer.create({
            http: this.http,
            userAgent: this.cfg.userAgent,
            waitMs: this.cfg.renderWaitMs,
            timeoutMs: this.cfg.requestTimeoutMs,
          });
          this.addLog('info', 'JavaScript rendering enabled (headless Chromium).');
        } catch (err) {
          this.info.renderer = 'static';
          this.warn(`Headless browser unavailable, crawling static HTML only: ${(err as Error).message.split('\n')[0]}`);
          this.emitEvent({ type: 'job', data: this.info });
        }
      }

      const startKey = normalizeUrl(this.startHost, this.options)!;
      this.seen.add(startKey);
      if (!robots.isAllowed(this.startHost.toString())) {
        this.recordSkipped(startKey, this.startHost.toString(), 0, null, 'blocked by robots.txt');
        throw new Error('The homepage is disallowed by the site’s robots.txt, so it cannot be crawled.');
      }
      this.enqueue({ key: startKey, url: this.startHost.toString(), depth: 0 }, null);

      const workers = Array.from({ length: this.options.concurrency }, () => this.worker());
      await Promise.all(workers);

      // Anything still queued was not visited because of the page limit or a stop.
      const leftoverReason = this.abort.signal.aborted ? 'not visited: crawl stopped' : 'not visited: page limit reached';
      for (const item of this.queue) {
        const rec = this.pages.get(item.key);
        if (rec && rec.status === 'queued') {
          rec.status = 'skipped';
          rec.reason = leftoverReason;
        }
      }
      if (this.queue.length && !this.abort.signal.aborted) {
        this.warn(`Page limit of ${this.options.maxPages} reached; ${this.queue.length} discovered page(s) were not visited.`);
      }
      this.queue = [];

      const home = this.pages.get(startKey);
      if (home && home.status !== 'done' && this.stats.crawled === 0 && !this.abort.signal.aborted) {
        throw new Error(home.error ?? home.reason ?? 'The homepage could not be crawled.');
      }
      this.info.status = this.abort.signal.aborted ? 'stopped' : 'completed';
      this.addLog('info', `Crawl ${this.info.status}: ${this.stats.crawled} page(s) crawled, ${this.results.length} match(es).`);
    } catch (err) {
      this.info.status = 'failed';
      this.info.error = (err as Error).message;
      this.addLog('error', this.info.error);
    } finally {
      clearTimeout(timeout);
      await this.renderer?.close();
      this.renderer = null;
      this.stats.finishedAt = Date.now();
      const stats = this.currentStats();
      this.emitEvent({ type: 'stats', data: stats });
      this.emitEvent({ type: 'done', data: { job: this.info, stats } });
    }
  }

  // ------------------------------------------------------------ internals

  private emitEvent(e: CrawlEvent) {
    this.emit('event', e);
  }

  private addLog(level: LogEntry['level'], message: string) {
    const entry = { t: Date.now(), level, message };
    this.log.push(entry);
    if (this.log.length > MAX_LOG) this.log.shift();
    this.emitEvent({ type: 'log', data: entry });
  }

  private warn(message: string) {
    this.info.warnings.push(message);
    this.addLog('warn', message);
  }

  private currentStats(): CrawlStats {
    let crawled = 0, failed = 0, skipped = 0, withMatches = 0;
    for (const p of this.pages.values()) {
      if (p.status === 'done') {
        crawled++;
        if (p.matchCount > 0) withMatches++;
      } else if (p.status === 'failed') failed++;
      else if (p.status === 'skipped') skipped++;
    }
    const end = this.stats.finishedAt ?? Date.now();
    Object.assign(this.stats, {
      discovered: this.pages.size,
      queued: this.queue.length,
      inProgress: this.inProgress,
      crawled,
      failed,
      skipped,
      matches: this.results.length,
      pagesWithMatches: withMatches,
      pagesWithoutMatches: crawled - withMatches,
      externalLinksIgnored: this.externalLinks.size,
      durationMs: end - this.stats.startedAt,
    });
    return { ...this.stats, currentUrls: [...this.stats.currentUrls] };
  }

  private emitStats() {
    this.emitEvent({ type: 'stats', data: this.currentStats() });
  }

  private notify() {
    const w = this.waiters;
    this.waiters = [];
    for (const fn of w) fn();
  }

  private waitForWork(): Promise<void> {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  private enqueue(item: QueueItem, parent: string | null) {
    const rec: PageRecord = { url: item.url, depth: item.depth, parent, status: 'queued', matchCount: 0 };
    this.pages.set(item.key, rec);
    this.queue.push(item);
    this.emitEvent({ type: 'page', data: rec });
    this.notify();
  }

  private recordSkipped(key: string, url: string, depth: number, parent: string | null, reason: string) {
    const rec: PageRecord = { url, depth, parent, status: 'skipped', matchCount: 0, reason };
    this.pages.set(key, rec);
    this.emitEvent({ type: 'page', data: rec });
  }

  private async worker(): Promise<void> {
    for (;;) {
      if (this.abort.signal.aborted) return;
      if (this.started >= this.options.maxPages) return;
      const item = this.queue.shift();
      if (!item) {
        if (this.inProgress === 0) {
          this.notify(); // wake idle siblings so they can exit too
          return;
        }
        await this.waitForWork();
        continue;
      }
      this.started++;
      this.inProgress++;
      try {
        await this.process(item);
      } finally {
        this.inProgress--;
        this.notify();
      }
    }
  }

  private robotsAllows(url: URL, robots: RobotsInfo | undefined): boolean {
    return robots ? robots.isAllowed(url.toString()) : true;
  }

  private async process(item: QueueItem): Promise<void> {
    const rec = this.pages.get(item.key)!;
    rec.status = 'crawling';
    this.stats.currentUrls.push(item.url);
    this.emitEvent({ type: 'page', data: rec });
    this.emitStats();
    const t0 = Date.now();
    const signal = this.abort.signal;
    try {
      await this.limiter.wait(signal);
      if (signal.aborted) throw new AbortedError();
      const claimed = new Set<string>();
      const page = await fetchPage(item.url, {
        http: {
          ...this.http,
          onRedirect: (_from, to) => {
            if (!isSameSite(to, this.startHost, this.options.includeSubdomains)) {
              throw new RedirectError(`Redirected off-site to ${to.host} — not followed.`);
            }
            const reason = skipReason(to);
            if (reason) throw new RedirectError(`Redirected to a ${reason} (${to.pathname}) — not followed.`);
            // Do not fetch a redirect target that is already queued or crawled; claim it otherwise.
            const key = normalizeUrl(to, this.options);
            if (key && key !== item.key && !claimed.has(key)) {
              if (this.seen.has(key)) {
                rec.finalUrl = to.toString();
                throw new RedirectError(`redirects to ${to.toString()}, which is already in the crawl — not followed`);
              }
              this.seen.add(key);
              claimed.add(key);
            }
          },
        },
        retries: this.cfg.maxRetries,
        renderer: this.renderer,
        signal,
        onRetry: (attempt, why) => this.addLog('warn', `Retrying ${item.url} (attempt ${attempt + 1}): ${why}`),
      });
      if (signal.aborted) throw new AbortedError();

      rec.httpStatus = page.status;
      rec.rendered = page.rendered;
      if (page.renderError) {
        rec.error = page.renderError;
        this.addLog('warn', `${item.url}: ${page.renderError}`);
      }

      // Redirects: treat the final URL as the page; skip if it is already known.
      const finalKey = normalizeUrl(page.finalUrl, this.options)!;
      if (finalKey !== item.key) {
        rec.finalUrl = page.finalUrl;
        if (this.seen.has(finalKey) && !claimed.has(finalKey)) {
          rec.status = 'skipped';
          rec.reason = `redirects to ${page.finalUrl}, which is already in the crawl`;
          return;
        }
        this.seen.add(finalKey);
        const finalUrl = new URL(page.finalUrl);
        const robots = await this.robots.get(finalUrl);
        if (!this.robotsAllows(finalUrl, robots)) {
          rec.status = 'skipped';
          rec.reason = 'redirect target blocked by robots.txt';
          return;
        }
      }

      const $ = parseHtml(page.html);
      const title = pageTitle($);
      rec.title = title;

      // Discover links (BFS: children go to the back of the queue).
      const links = extractLinks($, page.finalUrl);
      rec.linksFound = links.length;
      const childDepth = item.depth + 1;
      for (const link of links) {
        if (!isSameSite(link, this.startHost, this.options.includeSubdomains)) {
          this.externalLinks.add(link.toString());
          continue;
        }
        const key = normalizeUrl(link, this.options);
        if (!key || this.seen.has(key)) continue;
        this.seen.add(key);
        const url = key; // crawl the normalised form
        const reason = skipReason(new URL(key));
        if (reason) {
          this.recordSkipped(key, url, childDepth, page.finalUrl, reason);
          continue;
        }
        if (childDepth > this.options.maxDepth) {
          this.recordSkipped(key, url, childDepth, page.finalUrl, `beyond max depth (${this.options.maxDepth})`);
          continue;
        }
        const linkUrl = new URL(key);
        const robots = await this.robots.get(linkUrl);
        if (!this.robotsAllows(linkUrl, robots)) {
          this.recordSkipped(key, url, childDepth, page.finalUrl, 'blocked by robots.txt');
          continue;
        }
        this.enqueue({ key, url, depth: childDepth }, page.finalUrl);
      }

      // Search the page.
      const remaining = this.cfg.maxResults - this.results.length;
      if (remaining > 0) {
        const found = extractMatches($, page.finalUrl, this.resolved, Math.min(this.cfg.maxMatchesPerPage, remaining));
        if (found.length >= this.cfg.maxMatchesPerPage) {
          this.addLog('warn', `${page.finalUrl}: more than ${this.cfg.maxMatchesPerPage} matches; showing the first ${this.cfg.maxMatchesPerPage}.`);
        }
        const batch: MatchResult[] = found.map((m) => ({
          ...m,
          id: `${this.id.slice(0, 8)}-${++this.seq}`,
          seq: this.seq,
          pageUrl: page.finalUrl,
          pageTitle: title,
          depth: item.depth,
        }));
        this.results.push(...batch);
        rec.matchCount = batch.length;
        if (batch.length) this.emitEvent({ type: 'results', data: batch });
        if (this.results.length >= this.cfg.maxResults && !this.stats.resultsTruncated) {
          this.stats.resultsTruncated = true;
          this.warn(`Result limit of ${this.cfg.maxResults} reached; further matches are not recorded.`);
        }
      }
      rec.status = 'done';
    } catch (err) {
      if (err instanceof AbortedError || signal.aborted) {
        rec.status = 'skipped';
        rec.reason = 'not visited: crawl stopped';
      } else if (err instanceof NotHtmlError) {
        rec.status = 'skipped';
        rec.reason = err.message;
      } else if (err instanceof RedirectError && /not followed/.test(err.message)) {
        rec.status = 'skipped';
        rec.reason = err.message;
      } else {
        rec.status = 'failed';
        rec.error = err instanceof Error ? err.message : String(err);
        if (err instanceof HttpStatusError) rec.httpStatus = err.status;
        if (err instanceof BlockedError) rec.error = `Blocked for safety: ${err.message}`;
        this.addLog('warn', `Failed ${item.url}: ${rec.error}`);
      }
    } finally {
      rec.durationMs = Date.now() - t0;
      const i = this.stats.currentUrls.indexOf(item.url);
      if (i >= 0) this.stats.currentUrls.splice(i, 1);
      this.emitEvent({ type: 'page', data: rec });
      this.emitStats();
    }
  }
}
