// Client for the online Crawl Finder API (apps/portfolio/api/crawl.ts).
// One POST runs one crawl; the response is NDJSON, one `{ type, data }` per line.
// Stopping = aborting the request, which stops the crawl on the server.
import { useCallback, useEffect, useReducer, useRef } from 'react';

export type SearchMode = 'auto' | 'tag' | 'text' | 'selector' | 'meta';
export type ResultKind = 'image' | 'link' | 'element' | 'text' | 'meta';
export type PageStatus = 'queued' | 'crawling' | 'done' | 'failed' | 'skipped';

export interface PageRecord {
  url: string;
  depth: number;
  status: PageStatus;
  httpStatus?: number;
  title?: string;
  matchCount: number;
  error?: string;
  reason?: string;
}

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

export interface CrawlStats {
  discovered: number;
  queued: number;
  inProgress: number;
  crawled: number;
  failed: number;
  skipped: number;
  matches: number;
  pagesWithMatches: number;
  externalLinksIgnored: number;
  durationMs: number;
  resultsTruncated: boolean;
}

export interface JobInfo {
  status: 'running' | 'stopping' | 'completed' | 'stopped' | 'failed';
  error?: string;
  warnings: string[];
}

export interface LogEntry {
  t: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface OnlineLimits {
  defaults: { maxPages: number; maxDepth: number; concurrency: number };
  limits: { maxPages: number; maxDepth: number; concurrency: number; timeBudgetSeconds: number };
  perIp: { crawls: number; windowMinutes: number };
}

export interface StartInfo {
  mode: Exclude<SearchMode, 'auto'>;
  query: string;
  explanation: string;
  startUrl: string;
}

export interface CrawlState {
  phase: 'idle' | 'starting' | 'running' | 'finished';
  start?: StartInfo;
  job?: JobInfo;
  stats?: CrawlStats;
  pages: Record<string, PageRecord>;
  results: MatchResult[];
  log: LogEntry[];
  error?: string;
}

type Action =
  | { type: 'reset' }
  | { type: 'starting' }
  | { type: 'event'; event: string; data: unknown }
  | { type: 'error'; message: string }
  | { type: 'ended' };

const initial: CrawlState = { phase: 'idle', pages: {}, results: [], log: [] };

function reducer(state: CrawlState, a: Action): CrawlState {
  switch (a.type) {
    case 'reset':
      return initial;
    case 'starting':
      return { ...initial, phase: 'starting' };
    case 'error':
      return { ...state, phase: 'finished', error: a.message };
    case 'ended':
      return state.phase === 'finished' ? state : { ...state, phase: 'finished', error: state.error ?? 'The connection ended before the crawl finished.' };
    case 'event':
      switch (a.event) {
        case 'start':
          return { ...state, phase: 'running', start: a.data as StartInfo };
        case 'page': {
          const p = a.data as PageRecord;
          return { ...state, pages: { ...state.pages, [p.url]: p } };
        }
        case 'results':
          return { ...state, results: state.results.concat(a.data as MatchResult[]) };
        case 'stats':
          return { ...state, stats: a.data as CrawlStats };
        case 'log':
          return { ...state, log: [...state.log, a.data as LogEntry].slice(-300) };
        case 'job':
          return { ...state, job: a.data as JobInfo };
        case 'done': {
          const d = a.data as { job: JobInfo; stats?: CrawlStats };
          return { ...state, phase: 'finished', job: d.job, stats: d.stats ?? state.stats };
        }
        default:
          return state; // ping and unknown events
      }
  }
}

/** Where the API lives. Same origin by default; set VITE_CRAWL_API_BASE to point elsewhere. */
export const API_URL = `${(import.meta.env.VITE_CRAWL_API_BASE ?? '').replace(/\/$/, '')}/api/crawl`;

export interface CrawlRequest {
  url: string;
  query: string;
  mode: SearchMode;
  options: { maxPages: number; maxDepth: number; ignoreQuery?: boolean; includeSubdomains?: boolean };
}

const stoppedByUser: Action = { type: 'event', event: 'done', data: { job: { status: 'stopped', warnings: [] } } };

export function useOnlineCrawl() {
  const [state, dispatch] = useReducer(reducer, initial);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const start = useCallback(async (req: CrawlRequest) => {
    const previous = abortRef.current;
    const ac = new AbortController();
    abortRef.current = ac;
    previous?.abort();
    dispatch({ type: 'starting' });
    let res: Response;
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
        signal: ac.signal,
      });
    } catch {
      if (ac.signal.aborted) {
        if (abortRef.current === ac) dispatch(stoppedByUser);
      }
      else dispatch({ type: 'error', message: 'Could not reach the crawler. Check your connection and try again.' });
      return;
    }
    if (!res.ok || !res.body) {
      let message = `The crawler returned an error (${res.status}).`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) message = body.error;
      } catch {
        // not JSON
      }
      dispatch({ type: 'error', message });
      return;
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line) continue;
          try {
            const msg = JSON.parse(line) as { type: string; data: unknown };
            dispatch({ type: 'event', event: msg.type, data: msg.data });
          } catch {
            // ignore a malformed line
          }
        }
      }
      dispatch({ type: 'ended' });
    } catch {
      if (ac.signal.aborted) {
        if (abortRef.current === ac) dispatch(stoppedByUser);
      } else {
        dispatch({ type: 'error', message: 'The connection to the crawler was interrupted.' });
      }
    }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const reset = useCallback(() => {
    const current = abortRef.current;
    abortRef.current = null;
    current?.abort();
    dispatch({ type: 'reset' });
  }, []);

  return { state, start, stop, reset };
}

export async function fetchLimits(signal?: AbortSignal): Promise<OnlineLimits | null> {
  try {
    const res = await fetch(API_URL, { signal });
    if (!res.ok) return null;
    return (await res.json()) as OnlineLimits;
  } catch {
    return null;
  }
}
