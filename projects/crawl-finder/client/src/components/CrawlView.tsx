import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileJson, Images, Layers, ListTree, Loader2, OctagonX, ScrollText, Square, Table2, WifiOff } from 'lucide-react';
import { api } from '../api';
import type { CrawlState } from '../useCrawl';
import { ImageGallery } from './ImageGallery';
import { PagesList } from './PagesList';
import { ResultsTable } from './ResultsTable';
import { StatCards } from './StatCards';
import { Badge, Button, Card, cx, shortUrl } from './ui';

type Tab = 'results' | 'gallery' | 'pages' | 'log';

const MODE_LABEL = { tag: 'HTML tag', text: 'Text', selector: 'CSS selector', meta: 'Metadata' } as const;

export function CrawlView({ state, onStop }: { state: CrawlState; onStop: () => void }) {
  const { job, stats, pages, results, log } = state;
  const [tab, setTab] = useState<Tab>('results');
  const [now, setNow] = useState(Date.now());
  const running = job ? job.status === 'running' || job.status === 'stopping' : state.phase === 'live';

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);

  const hasImages = useMemo(() => results.some((r) => r.kind === 'image'), [results]);
  useEffect(() => {
    if (tab === 'gallery' && !hasImages) setTab('results');
  }, [hasImages, tab]);

  if (!job || !stats) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-600" /> Connecting to the crawler…
      </Card>
    );
  }

  const origin = new URL(job.startUrl).origin;
  const processed = stats.crawled + stats.failed;
  const planned = Math.min(job.options.maxPages, processed + stats.queued + stats.inProgress);
  const pct = running ? (planned ? Math.min(99, Math.round((processed / planned) * 100)) : 2) : 100;

  const status = {
    running: { label: 'Crawling', tone: 'indigo' as const, icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    stopping: { label: 'Stopping…', tone: 'amber' as const, icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    completed: { label: 'Completed', tone: 'green' as const, icon: <CheckCircle2 className="h-3 w-3" /> },
    stopped: { label: 'Stopped', tone: 'amber' as const, icon: <Square className="h-3 w-3" /> },
    failed: { label: 'Failed', tone: 'rose' as const, icon: <OctagonX className="h-3 w-3" /> },
  }[job.status];

  const tabs: { id: Tab; label: string; icon: typeof Table2; count?: number; show: boolean }[] = [
    { id: 'results', label: 'Results', icon: Table2, count: results.length, show: true },
    { id: 'gallery', label: 'Image gallery', icon: Images, count: results.filter((r) => r.kind === 'image').length, show: hasImages },
    { id: 'pages', label: 'Pages', icon: ListTree, count: pages.length, show: true },
    { id: 'log', label: 'Activity', icon: ScrollText, show: true },
  ];

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={status.tone}>
                {status.icon}
                {status.label}
              </Badge>
              <Badge>{MODE_LABEL[job.mode]}</Badge>
              {job.renderer === 'playwright' ? <Badge tone="violet">JavaScript rendering</Badge> : <Badge>Static HTML</Badge>}
              {state.connection === 'reconnecting' && running && (
                <Badge tone="amber">
                  <WifiOff className="h-3 w-3" /> Reconnecting
                </Badge>
              )}
            </div>
            <h2 className="mt-2 truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
              Searching <span className="font-mono text-indigo-600">{job.query}</span> on {shortUrl(job.startUrl)}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Up to {job.options.maxPages.toLocaleString()} pages · depth {job.options.maxDepth} · {job.options.concurrency} at a time
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {running ? (
              <Button variant="danger" onClick={onStop} disabled={job.status === 'stopping'}>
                <Square className="h-4 w-4 fill-current" /> {job.status === 'stopping' ? 'Stopping…' : 'Stop crawling'}
              </Button>
            ) : null}
            <a href={api.exportUrl(job.id, 'json')} download>
              <Button disabled={!results.length && running}>
                <FileJson className="h-4 w-4" /> Export JSON
              </Button>
            </a>
            <a href={api.exportUrl(job.id, 'csv')} download>
              <Button disabled={!results.length && running}>
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </a>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="tabular-nums">
              {processed.toLocaleString()} of {running ? `${planned.toLocaleString()}+` : processed.toLocaleString()} pages processed
              {stats.skipped > 0 && ` · ${stats.skipped} skipped`}
              {stats.externalLinksIgnored > 0 && ` · ${stats.externalLinksIgnored} external links ignored`}
            </span>
            <span className="font-medium tabular-nums">{pct}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={cx('h-full rounded-full transition-all duration-500', job.status === 'failed' ? 'bg-rose-500' : running ? 'progress-live bg-indigo-500' : 'bg-emerald-500')}
              style={{ width: `${pct}%` }}
            />
          </div>
          {running && (
            <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
              <span className="shrink-0 text-slate-500">Visiting</span>
              <span className="truncate font-mono text-xs text-slate-800">{stats.currentUrls.length ? stats.currentUrls.map((u) => shortUrl(u, origin)).join('  ·  ') : 'waiting…'}</span>
            </div>
          )}
        </div>
      </Card>

      {job.status === 'failed' && job.error && (
        <div className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
          <OctagonX className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">The crawl could not complete</p>
            <p className="mt-0.5">{job.error}</p>
          </div>
        </div>
      )}
      {job.warnings.length > 0 && (
        <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <ul className="space-y-0.5">
            {job.warnings.slice(-4).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <StatCards stats={stats} now={now} />

      <Card className="overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-2 pt-2" role="tablist">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cx(
                  '-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition',
                  tab === t.id ? 'border-indigo-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800',
                )}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
                {t.count !== undefined && <span className={cx('rounded-full px-1.5 py-0.5 text-[11px] tabular-nums', tab === t.id ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500')}>{t.count.toLocaleString()}</span>}
              </button>
            ))}
        </div>
        {tab === 'results' && <ResultsTable results={results} origin={origin} live={running} />}
        {tab === 'gallery' && <ImageGallery results={results} origin={origin} />}
        {tab === 'pages' && <PagesList pages={pages} origin={origin} />}
        {tab === 'log' && (
          <ul className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto font-mono text-xs">
            {log
              .slice()
              .reverse()
              .map((l, i) => (
                <li key={i} className="flex gap-3 px-4 py-2">
                  <span className="shrink-0 text-slate-400 tabular-nums">{new Date(l.t).toLocaleTimeString()}</span>
                  <span className={cx('break-all', l.level === 'error' ? 'text-rose-600' : l.level === 'warn' ? 'text-amber-700' : 'text-slate-700')}>{l.message}</span>
                </li>
              ))}
          </ul>
        )}
      </Card>
      {stats.resultsTruncated && (
        <p className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <Layers className="h-3.5 w-3.5" /> The result limit was reached, so some matches were not recorded.
        </p>
      )}
    </div>
  );
}
