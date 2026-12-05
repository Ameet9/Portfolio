// Shared types. Mirrored in client/src/types.ts; keep the two in sync.

export type SearchMode = 'auto' | 'tag' | 'text' | 'selector' | 'meta';
export type ResolvedMode = Exclude<SearchMode, 'auto'>;

export interface CrawlOptions {
  maxPages: number;
  maxDepth: number;
  concurrency: number;
  delayMs: number;
  renderJs: boolean;
  ignoreQuery: boolean;
  includeSubdomains: boolean;
}

export type PageStatus = 'queued' | 'crawling' | 'done' | 'failed' | 'skipped';

export interface PageRecord {
  url: string;
  depth: number;
  parent: string | null;
  status: PageStatus;
  httpStatus?: number;
  finalUrl?: string;
  title?: string;
  matchCount: number;
  error?: string;
  /** Why a page was skipped (robots, off-site redirect, non-HTML, depth...). */
  reason?: string;
  rendered?: boolean;
  durationMs?: number;
  linksFound?: number;
}

export type ResultKind = 'image' | 'link' | 'element' | 'text' | 'meta';

export interface MatchResult {
  id: string;
  seq: number;
  pageUrl: string;
  pageTitle: string;
  depth: number;
  kind: ResultKind;
  match: string;
  details: Record<string, unknown>;
  html?: string;
}

export type JobStatus = 'running' | 'stopping' | 'completed' | 'stopped' | 'failed';

export interface CrawlStats {
  discovered: number;
  queued: number;
  inProgress: number;
  crawled: number;
  failed: number;
  skipped: number;
  matches: number;
  pagesWithMatches: number;
  pagesWithoutMatches: number;
  externalLinksIgnored: number;
  currentUrls: string[];
  startedAt: number;
  finishedAt?: number;
  durationMs: number;
  resultsTruncated: boolean;
}

export interface JobInfo {
  id: string;
  startUrl: string;
  query: string;
  mode: ResolvedMode;
  requestedMode: SearchMode;
  options: CrawlOptions;
  status: JobStatus;
  error?: string;
  renderer: 'playwright' | 'static';
  warnings: string[];
}

export interface LogEntry {
  t: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface CrawlSnapshot {
  job: JobInfo;
  stats: CrawlStats;
  pages: PageRecord[];
  results: MatchResult[];
  log: LogEntry[];
}
