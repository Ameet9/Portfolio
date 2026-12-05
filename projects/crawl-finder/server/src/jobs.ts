import type { Config } from './config.js';
import { CrawlJob } from './crawler/CrawlJob.js';
import type { ResolvedQuery } from './crawler/extract.js';
import type { CrawlOptions, SearchMode } from './types.js';

export class TooManyJobsError extends Error {}

/** In-memory registry of crawl jobs with a concurrency cap and TTL cleanup. */
export class JobManager {
  private jobs = new Map<string, CrawlJob>();
  private finishedAt = new Map<string, number>();
  private timer: NodeJS.Timeout;

  constructor(private cfg: Config) {
    this.timer = setInterval(() => this.sweep(), 60_000);
    this.timer.unref();
  }

  get runningCount(): number {
    let n = 0;
    for (const j of this.jobs.values()) if (!j.isFinished) n++;
    return n;
  }

  create(startUrl: URL, resolved: ResolvedQuery, requestedMode: SearchMode, options: CrawlOptions): CrawlJob {
    if (this.runningCount >= this.cfg.maxConcurrentJobs) {
      throw new TooManyJobsError(`Too many crawls are running (limit ${this.cfg.maxConcurrentJobs}). Stop one or wait for it to finish.`);
    }
    const job = new CrawlJob(startUrl, resolved, requestedMode, options, this.cfg);
    this.jobs.set(job.id, job);
    job.on('event', (e: { type: string }) => {
      if (e.type === 'done') this.finishedAt.set(job.id, Date.now());
    });
    void job.run();
    return job;
  }

  get(id: string): CrawlJob | undefined {
    return this.jobs.get(id);
  }

  private sweep() {
    const now = Date.now();
    for (const [id, at] of this.finishedAt) {
      if (now - at > this.cfg.jobTtlMs) {
        this.jobs.get(id)?.removeAllListeners();
        this.jobs.delete(id);
        this.finishedAt.delete(id);
      }
    }
  }

  stopAll() {
    for (const j of this.jobs.values()) j.stop('Server shutting down.');
    clearInterval(this.timer);
  }
}
