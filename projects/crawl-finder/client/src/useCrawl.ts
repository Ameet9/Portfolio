import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type StartRequest } from './api';
import type { CrawlSnapshot, CrawlStats, JobInfo, LogEntry, MatchResult, PageRecord } from './types';

export type Phase = 'idle' | 'starting' | 'live' | 'finished';

export interface CrawlState {
  phase: Phase;
  id: string | null;
  job: JobInfo | null;
  stats: CrawlStats | null;
  pages: PageRecord[];
  results: MatchResult[];
  log: LogEntry[];
  error: string | null;
  connection: 'open' | 'reconnecting' | 'closed';
}

const initial: CrawlState = {
  phase: 'idle', id: null, job: null, stats: null, pages: [], results: [], log: [], error: null, connection: 'closed',
};

type Pending = {
  snapshot?: CrawlSnapshot;
  pages: Map<string, PageRecord>;
  results: MatchResult[];
  log: LogEntry[];
  stats?: CrawlStats;
  job?: JobInfo;
  done?: { job: JobInfo; stats: CrawlStats };
};

const emptyPending = (): Pending => ({ pages: new Map(), results: [], log: [] });

function setUrlParam(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('crawl', id);
  else url.searchParams.delete('crawl');
  window.history.replaceState(null, '', url);
}

/** Crawl state fed by Server-Sent Events. Events are buffered and applied ~6x per second. */
export function useCrawl() {
  const [state, setState] = useState<CrawlState>(initial);
  const esRef = useRef<EventSource | null>(null);
  const pending = useRef<Pending>(emptyPending());
  const timer = useRef<number | null>(null);

  const flush = useCallback(() => {
    timer.current = null;
    const p = pending.current;
    pending.current = emptyPending();
    setState((s) => {
      let next = { ...s };
      if (p.snapshot) {
        next = { ...next, job: p.snapshot.job, stats: p.snapshot.stats, pages: p.snapshot.pages, results: p.snapshot.results, log: p.snapshot.log };
      }
      if (p.pages.size) {
        const index = new Map(next.pages.map((pg, i) => [pg.url, i]));
        const pages = next.pages.slice();
        for (const [url, rec] of p.pages) {
          const i = index.get(url);
          if (i === undefined) {
            index.set(url, pages.length);
            pages.push(rec);
          } else pages[i] = rec;
        }
        next.pages = pages;
      }
      if (p.results.length) {
        const known = new Set(next.results.slice(-p.results.length * 2).map((r) => r.id));
        next.results = next.results.concat(p.results.filter((r) => !known.has(r.id)));
      }
      if (p.log.length) next.log = next.log.concat(p.log).slice(-500);
      if (p.job) next.job = p.job;
      if (p.stats) next.stats = p.stats;
      if (p.done) {
        next.job = p.done.job;
        next.stats = p.done.stats;
        next.phase = 'finished';
        next.connection = 'closed';
      }
      return next;
    });
  }, []);

  const schedule = useCallback(() => {
    if (timer.current === null) timer.current = window.setTimeout(flush, 160);
  }, [flush]);

  const connect = useCallback(
    (id: string) => {
      esRef.current?.close();
      const es = new EventSource(api.eventsUrl(id));
      esRef.current = es;
      const on = <T,>(name: string, fn: (data: T) => void) =>
        es.addEventListener(name, (ev) => {
          fn(JSON.parse((ev as MessageEvent).data) as T);
          schedule();
        });
      on<CrawlSnapshot>('snapshot', (snap) => {
        // A snapshot replaces everything (also after a reconnect).
        pending.current = { ...emptyPending(), snapshot: snap };
        setState((s) => ({ ...s, connection: 'open' }));
      });
      on<PageRecord>('page', (rec) => pending.current.pages.set(rec.url, rec));
      on<MatchResult[]>('results', (batch) => pending.current.results.push(...batch));
      on<LogEntry>('log', (entry) => pending.current.log.push(entry));
      on<CrawlStats>('stats', (stats) => (pending.current.stats = stats));
      on<JobInfo>('job', (job) => (pending.current.job = job));
      on<{ job: JobInfo; stats: CrawlStats }>('done', (d) => {
        pending.current.done = d;
        es.close();
        flush();
      });
      es.onerror = () => {
        if (es.readyState === EventSource.CLOSED) {
          // Server said no (e.g. crawl expired). Fall back to a final state.
          setState((s) => (s.phase === 'finished' ? s : { ...s, phase: s.job ? 'finished' : 'idle', connection: 'closed', error: s.job ? s.error : 'This crawl is no longer available.' }));
        } else {
          setState((s) => (s.phase === 'finished' ? s : { ...s, connection: 'reconnecting' }));
        }
      };
    },
    [flush, schedule],
  );

  const start = useCallback(
    async (req: StartRequest) => {
      setState((s) => ({ ...s, phase: 'starting', error: null }));
      try {
        const res = await api.start(req);
        pending.current = emptyPending();
        setState({ ...initial, phase: 'live', id: res.id, connection: 'reconnecting' });
        setUrlParam(res.id);
        connect(res.id);
      } catch (err) {
        setState((s) => ({ ...s, phase: 'idle', error: (err as Error).message }));
      }
    },
    [connect],
  );

  const stop = useCallback(async () => {
    if (!state.id) return;
    try {
      await api.stop(state.id);
    } catch (err) {
      setState((s) => ({ ...s, error: (err as Error).message }));
    }
  }, [state.id]);

  const reset = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
    pending.current = emptyPending();
    setUrlParam(null);
    setState(initial);
  }, []);

  // Reconnect to a crawl from the URL (?crawl=<id>) after a page refresh.
  useEffect(() => {
    const id = new URL(window.location.href).searchParams.get('crawl');
    if (id && /^[0-9a-f-]{36}$/i.test(id)) {
      setState({ ...initial, phase: 'live', id, connection: 'reconnecting' });
      connect(id);
    }
    return () => esRef.current?.close();
  }, [connect]);

  return { state, start, stop, reset };
}
