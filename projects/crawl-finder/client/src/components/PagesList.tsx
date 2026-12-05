import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, CircleDashed, Loader2, XCircle } from 'lucide-react';
import type { PageRecord, PageStatus } from '../types';
import { Badge, cx, shortUrl } from './ui';

const STATUS: Record<PageStatus, { label: string; icon: typeof CheckCircle2; className: string }> = {
  done: { label: 'Crawled', icon: CheckCircle2, className: 'text-emerald-600' },
  crawling: { label: 'Crawling', icon: Loader2, className: 'text-indigo-600 animate-spin' },
  queued: { label: 'Queued', icon: CircleDashed, className: 'text-slate-400' },
  failed: { label: 'Failed', icon: XCircle, className: 'text-rose-600' },
  skipped: { label: 'Skipped', icon: Ban, className: 'text-slate-400' },
};

export function PagesList({ pages, origin }: { pages: PageRecord[]; origin: string }) {
  const [filter, setFilter] = useState<PageStatus | 'all'>('all');
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: pages.length };
    for (const p of pages) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [pages]);
  const rows = filter === 'all' ? pages : pages.filter((p) => p.status === filter);
  const filters: (PageStatus | 'all')[] = ['all', 'done', 'crawling', 'queued', 'failed', 'skipped'];

  return (
    <div>
      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 p-3 sm:p-4">
        {filters
          .filter((f) => f === 'all' || counts[f])
          .map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cx('rounded-full border px-3 py-1 text-xs font-medium transition', filter === f ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}
            >
              {f === 'all' ? 'All' : STATUS[f].label} <span className="ml-0.5 tabular-nums opacity-70">{counts[f] ?? 0}</span>
            </button>
          ))}
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.slice(0, 1000).map((p) => {
          const s = STATUS[p.status];
          const note = p.error ?? p.reason;
          return (
            <li key={p.url} className="flex items-start gap-3 px-3 py-2.5 sm:px-4">
              <s.icon className={cx('mt-0.5 h-4 w-4 shrink-0', s.className)} aria-label={s.label} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="truncate font-mono text-xs text-slate-800 hover:text-indigo-600" title={p.url}>
                    {shortUrl(p.url, origin)}
                  </a>
                  {p.title && <span className="truncate text-xs text-slate-500">· {p.title}</span>}
                </div>
                {note && <p className={cx('mt-0.5 text-xs', p.status === 'failed' ? 'text-rose-600' : 'text-slate-500')}>{note}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {p.matchCount > 0 && <Badge tone="indigo">{p.matchCount} match{p.matchCount === 1 ? '' : 'es'}</Badge>}
                {p.httpStatus && p.httpStatus >= 400 && <Badge tone="rose">{p.httpStatus}</Badge>}
                <Badge>depth {p.depth}</Badge>
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > 1000 && <p className="p-4 text-center text-xs text-slate-500">Showing the first 1,000 pages. Export JSON for the full list.</p>}
    </div>
  );
}
