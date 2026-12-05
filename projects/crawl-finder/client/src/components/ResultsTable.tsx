import { Fragment, useMemo, useState } from 'react';
import { ChevronRight, Code2, ExternalLink, FileText, Image as ImageIcon, ImageOff, Link2, Search, Tags, Text } from 'lucide-react';

import type { MatchResult, ResultKind } from '../types';
import { DetailsView } from './DetailsView';
import { HtmlModal } from './HtmlModal';
import { Badge, Button, CopyButton, IconButton, cx, shortUrl } from './ui';

const KIND_META: Record<ResultKind, { label: string; icon: typeof ImageIcon; tone: 'indigo' | 'sky' | 'violet' | 'amber' | 'green' }> = {
  image: { label: 'Image', icon: ImageIcon, tone: 'violet' },
  link: { label: 'Link', icon: Link2, tone: 'sky' },
  element: { label: 'Element', icon: Tags, tone: 'indigo' },
  text: { label: 'Text', icon: Text, tone: 'amber' },
  meta: { label: 'Metadata', icon: FileText, tone: 'green' },
};

function Thumb({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(!src);
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-100 text-slate-400">
      {!failed && src ? <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-full w-full object-cover" onError={() => setFailed(true)} /> : <ImageOff className="h-4 w-4" />}
    </span>
  );
}

type Sort = 'order' | 'page' | 'kind' | 'match';
const PAGE_SIZE = 100;

/** One-line summary for the "Extracted information" column. */
function summary(r: MatchResult): string {
  const d = r.details as Record<string, unknown>;
  switch (r.kind) {
    case 'image':
      return [d.alt ? `alt: “${d.alt}”` : 'no alt text', d.width && d.height ? `${d.width}×${d.height}` : null, d.broken ? 'broken' : null, d.lazySources ? 'lazy-loaded' : null].filter(Boolean).join(' · ');
    case 'link':
      return [d.text ? `“${d.text}”` : 'no link text', d.internal === true ? 'internal' : d.internal === false ? 'external' : null].filter(Boolean).join(' · ');
    case 'text':
      return String(d.context ?? '');
    case 'meta':
      return [d.description ? String(d.description) : 'no description', d.canonical ? `canonical: ${shortUrl(String(d.canonical))}` : null].filter(Boolean).join(' · ');
    default:
      return [d.path ? String(d.path) : null, d.text ? String(d.text) : null].filter(Boolean).join(' · ');
  }
}

function copyValue(r: MatchResult): string {
  const d = r.details as Record<string, unknown>;
  if (r.kind === 'image') return String(d.previewUrl ?? d.src ?? '');
  if (r.kind === 'link') return String(d.href ?? '');
  if (r.kind === 'text') return String(d.context ?? r.match);
  if (r.html) return r.html;
  return JSON.stringify({ pageUrl: r.pageUrl, ...d }, null, 2);
}

export function ResultsTable({ results, origin, live }: { results: MatchResult[]; origin: string; live: boolean }) {
  const [filter, setFilter] = useState('');
  const [kind, setKind] = useState<ResultKind | 'all'>('all');
  const [page, setPage] = useState('all');
  const [sort, setSort] = useState<Sort>('order');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<MatchResult | null>(null);

  const kinds = useMemo(() => [...new Set(results.map((r) => r.kind))], [results]);
  const pages = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of results) m.set(r.pageUrl, (m.get(r.pageUrl) ?? 0) + 1);
    return [...m.entries()];
  }, [results]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    let out = results.filter(
      (r) =>
        (kind === 'all' || r.kind === kind) &&
        (page === 'all' || r.pageUrl === page) &&
        (!q || r.pageUrl.toLowerCase().includes(q) || r.pageTitle.toLowerCase().includes(q) || r.match.toLowerCase().includes(q) || summary(r).toLowerCase().includes(q)),
    );
    if (sort !== 'order') {
      out = out.slice().sort((a, b) => {
        if (sort === 'page') return a.pageUrl.localeCompare(b.pageUrl) || a.seq - b.seq;
        if (sort === 'kind') return a.kind.localeCompare(b.kind) || a.seq - b.seq;
        return a.match.localeCompare(b.match);
      });
    }
    return out;
  }, [results, filter, kind, page, sort]);

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (!results.length) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Search className="h-6 w-6" />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-700">{live ? 'Looking for matches…' : 'No matches found'}</p>
        <p className="mt-1 max-w-sm text-sm text-slate-500">
          {live ? 'Results appear here as soon as each page is searched.' : 'None of the crawled pages contained what you searched for. Try another query or search mode.'}
        </p>
      </div>
    );
  }

  const select = 'h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-xs outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10';

  return (
    <div>
      <div className="flex flex-col gap-2 border-b border-slate-100 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:p-4">
        <div className="relative flex-1 sm:min-w-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter results…" className={cx(select, 'w-full pl-9')} aria-label="Filter results" />
        </div>
        <div className="flex flex-wrap gap-2 [&>select]:min-w-0 [&>select]:flex-1 sm:[&>select]:flex-none">
          {kinds.length > 1 && (
            <select value={kind} onChange={(e) => setKind(e.target.value as ResultKind | 'all')} className={select} aria-label="Filter by type">
              <option value="all">All types</option>
              {kinds.map((k) => (
                <option key={k} value={k}>{KIND_META[k].label}</option>
              ))}
            </select>
          )}
          <select value={page} onChange={(e) => setPage(e.target.value)} className={cx(select, 'max-w-60')} aria-label="Filter by page">
            <option value="all">All pages ({pages.length})</option>
            {pages.map(([u, n]) => (
              <option key={u} value={u}>{shortUrl(u, origin)} ({n})</option>
            ))}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={select} aria-label="Sort">
            <option value="order">Crawl order</option>
            <option value="page">Page URL</option>
            <option value="kind">Type</option>
            <option value="match">Match A–Z</option>
          </select>
        </div>
        <span className="text-xs text-slate-500 tabular-nums sm:ml-auto">
          {rows.length.toLocaleString()} of {results.length.toLocaleString()}
        </span>
      </div>

      {/* Mobile: stacked cards */}
      <ul className="divide-y divide-slate-100 sm:hidden">
        {rows.slice(0, limit).map((r) => {
          const meta = KIND_META[r.kind];
          const isOpen = open.has(r.id);
          return (
            <li key={r.id} className="px-3 py-3">
              <div className="flex items-start gap-3">
                {r.kind === 'image' && <Thumb src={typeof r.details.previewUrl === 'string' ? (r.details.previewUrl as string) : null} />}
                <button type="button" onClick={() => toggle(r.id)} className="min-w-0 flex-1 text-left" aria-expanded={isOpen}>
                  <div className="flex items-center gap-2">
                    <Badge tone={meta.tone}>
                      <meta.icon className="h-3 w-3" />
                      {meta.label}
                    </Badge>
                    <span className="truncate font-mono text-xs text-slate-500">{shortUrl(r.pageUrl, origin)}</span>
                  </div>
                  <div className={cx('mt-1 break-all text-slate-900', r.kind !== 'text' ? 'font-mono text-xs line-clamp-2' : 'text-sm')}>{r.match}</div>
                  <div className="mt-1 line-clamp-2 text-xs text-slate-500">{summary(r)}</div>
                </button>
                <div className="-mt-1 -mr-1 flex shrink-0 flex-col">
                  <CopyButton text={copyValue(r)} />
                  <a href={r.pageUrl} target="_blank" rel="noopener noreferrer" aria-label="Open original page" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>
              {isOpen && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-3 flex flex-wrap gap-2">
                    <CopyButton text={JSON.stringify(r, null, 2)} label="Copy JSON" withText />
                    {r.html && (
                      <Button size="sm" onClick={() => setModal(r)}>
                        <Code2 className="h-4 w-4" /> View HTML
                      </Button>
                    )}
                  </div>
                  <DetailsView result={r} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-slate-50/80 text-xs font-medium text-slate-500">
            <tr>
              <th className="w-8 py-2.5 pl-3" />
              <th className="w-[38%] px-3 py-2.5 md:w-[20%]">Page URL</th>
              <th className="hidden w-[16%] px-3 py-2.5 lg:table-cell">Page title</th>
              <th className="px-3 py-2.5 md:w-[24%]">Match</th>
              <th className="hidden px-3 py-2.5 md:table-cell">Extracted information</th>
              <th className="w-[92px] px-3 py-2.5 text-right sm:w-[124px]">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, limit).map((r) => {
              const meta = KIND_META[r.kind];
              const isOpen = open.has(r.id);
              const preview = r.kind === 'image' && typeof r.details.previewUrl === 'string' ? (r.details.previewUrl as string) : null;
              return (
                <Fragment key={r.id}>
                  <tr className={cx('group align-top transition-colors hover:bg-slate-50/60', isOpen && 'bg-slate-50/60')}>
                    <td className="py-3 pl-3">
                      <IconButton label={isOpen ? 'Hide details' : 'Show details'} onClick={() => toggle(r.id)} className="-my-1 h-7 w-7" aria-expanded={isOpen}>
                        <ChevronRight className={cx('h-4 w-4 transition-transform', isOpen && 'rotate-90')} />
                      </IconButton>
                    </td>
                    <td className="px-3 py-3">
                      <a href={r.pageUrl} target="_blank" rel="noopener noreferrer" className="block truncate font-mono text-xs text-slate-700 hover:text-indigo-600" title={r.pageUrl}>
                        {shortUrl(r.pageUrl, origin)}
                      </a>
                      <div className="mt-1 truncate text-xs text-slate-400 lg:hidden">{r.pageTitle}</div>
                    </td>
                    <td className="hidden px-3 py-3 lg:table-cell">
                      <div className="truncate text-slate-600" title={r.pageTitle}>{r.pageTitle || <span className="text-slate-400 italic">Untitled</span>}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-start gap-2">
                        {r.kind === 'image' && <Thumb src={preview} />}
                        <div className="min-w-0">
                          <Badge tone={meta.tone}>
                            <meta.icon className="h-3 w-3" />
                            {meta.label}
                          </Badge>
                          <div className={cx('mt-1 truncate text-slate-900', r.kind !== 'text' && 'font-mono text-xs')} title={r.match}>{r.match}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 md:table-cell">
                      <div className="line-clamp-2 text-xs leading-relaxed text-slate-600">{summary(r)}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="-my-1 flex justify-end">
                        <CopyButton text={copyValue(r)} />
                        <a href={r.pageUrl} target="_blank" rel="noopener noreferrer" title="Open original page" aria-label="Open original page" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        {r.html ? (
                          <IconButton label="View extracted HTML" onClick={() => setModal(r)} className="hidden sm:inline-flex">
                            <Code2 className="h-4 w-4" />
                          </IconButton>
                        ) : (
                          <span className="hidden w-8 sm:inline-block" />
                        )}
                      </div>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-slate-50/60">
                      <td />
                      <td colSpan={5} className="px-3 pt-1 pb-5">
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <a href={r.pageUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-xs break-all text-indigo-600 hover:underline">{r.pageUrl}</a>
                            <div className="flex gap-2">
                              <CopyButton text={JSON.stringify(r, null, 2)} label="Copy JSON" withText />
                              {r.html && (
                                <Button size="sm" onClick={() => setModal(r)}>
                                  <Code2 className="h-4 w-4" /> View HTML
                                </Button>
                              )}
                            </div>
                          </div>
                          <DetailsView result={r} />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="flex justify-center border-t border-slate-100 p-4">
          <Button onClick={() => setLimit(limit + PAGE_SIZE)}>Show more ({(rows.length - limit).toLocaleString()} remaining)</Button>
        </div>
      )}
      {modal && <HtmlModal title={`HTML · ${shortUrl(modal.pageUrl, origin)}`} html={modal.html ?? ''} onClose={() => setModal(null)} />}
    </div>
  );
}
