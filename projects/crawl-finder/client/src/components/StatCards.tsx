import { CheckCircle2, Clock, FileSearch, Layers, SearchX, XCircle } from 'lucide-react';
import type { CrawlStats } from '../types';
import { cx, formatDuration } from './ui';

export function StatCards({ stats, now }: { stats: CrawlStats; now: number }) {
  const duration = stats.finishedAt ? stats.durationMs : now - stats.startedAt;
  const items = [
    { label: 'Pages discovered', value: stats.discovered, icon: Layers, tone: 'text-slate-500 bg-slate-100' },
    { label: 'Crawled successfully', value: stats.crawled, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Matches found', value: stats.matches, icon: FileSearch, tone: 'text-indigo-600 bg-indigo-50', highlight: true },
    { label: 'Pages with no match', value: stats.pagesWithoutMatches, icon: SearchX, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Failed pages', value: stats.failed, icon: XCircle, tone: 'text-rose-600 bg-rose-50' },
    { label: 'Duration', value: formatDuration(Math.max(0, duration)), icon: Clock, tone: 'text-sky-600 bg-sky-50' },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((it) => (
        <div key={it.label} className={cx('rounded-2xl border bg-white p-4 shadow-sm shadow-slate-900/[0.03]', it.highlight ? 'border-indigo-200 ring-1 ring-indigo-100' : 'border-slate-200/80')}>
          <div className="flex items-center gap-2">
            <span className={cx('flex h-7 w-7 items-center justify-center rounded-lg', it.tone)}>
              <it.icon className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{typeof it.value === 'number' ? it.value.toLocaleString() : it.value}</div>
          <div className="mt-0.5 text-xs text-slate-500">{it.label}</div>
        </div>
      ))}
    </div>
  );
}
