// In-page Crawl Finder: start a crawl, watch it stream in, filter and export results.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { exportCsv, exportJson } from './exportResults';
import { fetchLimits, useOnlineCrawl, type MatchResult, type OnlineLimits, type SearchMode } from './useOnlineCrawl';

const MODES: { value: SearchMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Works out what you mean' },
  { value: 'tag', label: 'HTML tag', hint: 'img, a, h1…' },
  { value: 'text', label: 'Text', hint: 'Words on the page' },
  { value: 'selector', label: 'CSS selector', hint: '.product-card' },
  { value: 'meta', label: 'Metadata', hint: 'title, description, og:*' },
];

const EXAMPLES = [
  { query: 'img', mode: 'tag' as SearchMode },
  { query: 'h1', mode: 'tag' as SearchMode },
  { query: 'meta', mode: 'meta' as SearchMode },
  { query: 'contact', mode: 'text' as SearchMode },
];

const input =
  'w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const btn = 'px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const PAGE_SIZE = 100;

type Tab = 'results' | 'pages' | 'log';

export default function CrawlRunner() {
  const { state, start, stop, reset } = useOnlineCrawl();
  const [limits, setLimits] = useState<OnlineLimits | null>(null);
  const [apiDown, setApiDown] = useState(false);
  const [url, setUrl] = useState('');
  const [query, setQuery] = useState('img');
  const [mode, setMode] = useState<SearchMode>('auto');
  const [maxPages, setMaxPages] = useState(25);
  const [maxDepth, setMaxDepth] = useState(3);
  const [ignoreQuery, setIgnoreQuery] = useState(false);
  const [includeSubdomains, setIncludeSubdomains] = useState(false);
  const [tab, setTab] = useState<Tab>('results');
  const [filter, setFilter] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetchLimits(ac.signal).then((l) => {
      if (ac.signal.aborted) return;
      if (!l) return setApiDown(true);
      setLimits(l);
      setMaxPages(l.defaults.maxPages);
      setMaxDepth(l.defaults.maxDepth);
    });
    return () => ac.abort();
  }, []);

  const busy = state.phase === 'starting' || state.phase === 'running';
  const pages = useMemo(() => Object.values(state.pages), [state.pages]);
  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!f) return state.results;
    return state.results.filter((r) => `${r.match} ${r.pageUrl} ${r.pageTitle} ${r.kind}`.toLowerCase().includes(f));
  }, [state.results, filter]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTab('results');
    setFilter('');
    setShown(PAGE_SIZE);
    setExpanded(null);
    void start({ url: url.trim(), query: query.trim(), mode, options: { maxPages, maxDepth, ignoreQuery, includeSubdomains } });
  }

  const status = state.job?.status;
  const s = state.stats;
  const progress = s && s.discovered ? Math.min(100, Math.round(((s.crawled + s.failed + s.skipped) / Math.max(1, Math.min(s.discovered, maxPages))) * 100)) : 0;

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 space-y-4">
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_auto]">
          <label className="space-y-1">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Website</span>
            <input
              className={input}
              type="text"
              inputMode="url"
              placeholder="example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
              disabled={busy}
              aria-label="Website URL"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Find</span>
            <input
              className={input}
              type="text"
              placeholder="img, pricing, .card, meta"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              required
              disabled={busy}
              aria-label="Search query"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Mode</span>
            <select className={input} value={mode} onChange={(e) => setMode(e.target.value as SearchMode)} disabled={busy} aria-label="Search mode">
              {MODES.map((m) => (
                <option key={m.value} value={m.value} title={m.hint}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <span>Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.query}
              type="button"
              disabled={busy}
              onClick={() => {
                setQuery(ex.query);
                setMode(ex.mode);
              }}
              className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono hover:bg-gray-200 dark:hover:bg-gray-700"
            >
              {ex.query}
            </button>
          ))}
        </div>

        <details className="text-sm">
          <summary className="cursor-pointer text-gray-600 dark:text-gray-400">Advanced settings</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="text-xs text-gray-600 dark:text-gray-400">Max pages (up to {limits?.limits.maxPages ?? '…'})</span>
              <input className={input} type="number" min={1} max={limits?.limits.maxPages} value={maxPages} disabled={busy}
                onChange={(e) => setMaxPages(Number(e.target.value))} />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-gray-600 dark:text-gray-400">Max depth (up to {limits?.limits.maxDepth ?? '…'})</span>
              <input className={input} type="number" min={0} max={limits?.limits.maxDepth} value={maxDepth} disabled={busy}
                onChange={(e) => setMaxDepth(Number(e.target.value))} />
            </label>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={ignoreQuery} disabled={busy} onChange={(e) => setIgnoreQuery(e.target.checked)} />
              <span className="text-xs">Treat URLs with different query strings as one page</span>
            </label>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={includeSubdomains} disabled={busy} onChange={(e) => setIncludeSubdomains(e.target.checked)} />
              <span className="text-xs">Include subdomains</span>
            </label>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-3">
          {busy ? (
            <button key="stop" type="button" onClick={stop} className={`${btn} bg-red-600 text-white hover:bg-red-700`}>
              Stop
            </button>
          ) : (
            <button key="start" type="submit" disabled={apiDown} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
              Start crawl
            </button>
          )}
          {state.phase === 'finished' && (
            <button type="button" onClick={reset} className={`${btn} border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800`}>
              Clear
            </button>
          )}
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {apiDown
              ? 'The online crawler is not reachable from here. Run it locally with the steps below.'
              : limits
                ? `Runs on the server: static HTML only, up to ${limits.limits.maxPages} pages and ${Math.round(limits.limits.timeBudgetSeconds / 60)} minutes per crawl, ${limits.perIp.crawls} crawls per ${limits.perIp.windowMinutes} minutes. Respects robots.txt.`
                : 'Checking the crawler…'}
          </p>
        </div>
      </form>

      {state.error && (
        <div role="alert" className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {state.error}
        </div>
      )}

      {state.phase !== 'idle' && !state.error && (
        <section className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm" role="status">
              <span className="text-gray-700 dark:text-gray-300">
                {state.phase === 'starting' && 'Starting…'}
                {state.start && <>{state.start.explanation.replace(/\.$/, '')} on <span className="font-mono">{new URL(state.start.startUrl).host}</span></>}
              </span>
              {status && <StatusBadge status={status} />}
            </div>
            <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
              <div
                className={`h-full transition-all ${busy ? 'bg-blue-500' : status === 'failed' ? 'bg-red-500' : 'bg-green-500'}`}
                style={{ width: `${state.phase === 'finished' ? 100 : progress}%` }}
              />
            </div>
            {state.job?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.job.error}</p>}
            {state.job?.warnings.map((w) => (
              <p key={w} className="text-xs text-amber-600 dark:text-amber-400">{w}</p>
            ))}
          </div>

          {s && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <Stat label="Matches" value={s.matches} accent />
              <Stat label="Pages crawled" value={s.crawled} />
              <Stat label="With matches" value={s.pagesWithMatches} />
              <Stat label="Failed" value={s.failed} />
              <Stat label="Skipped" value={s.skipped} />
              <Stat label="Time" value={`${(s.durationMs / 1000).toFixed(1)}s`} />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-800">
            <div className="flex gap-1" role="group" aria-label="Crawl output">
              {(['results', 'pages', 'log'] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                  className={`px-3 py-2 text-sm capitalize border-b-2 -mb-px ${
                    tab === t ? 'border-blue-500 text-blue-600 dark:text-blue-400' : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {t} {t === 'results' ? `(${state.results.length})` : t === 'pages' ? `(${pages.length})` : ''}
                </button>
              ))}
            </div>
            {state.results.length > 0 && (
              <div className="flex gap-2 pb-2">
                <button className={`${btn} py-1 text-xs border border-gray-300 dark:border-gray-700`} onClick={() => exportCsv(state)}>
                  Export CSV
                </button>
                <button className={`${btn} py-1 text-xs border border-gray-300 dark:border-gray-700`} onClick={() => exportJson(state)}>
                  Export JSON
                </button>
              </div>
            )}
          </div>

          {tab === 'results' && (
            <div className="space-y-3">
              <input className={input} placeholder="Filter results" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter results" />
              {filtered.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{busy ? 'Waiting for matches…' : 'No matches.'}</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800/40 text-xs text-gray-500 dark:text-gray-400">
                      <tr>
                        <th className="px-3 py-2 text-left w-12">#</th>
                        <th className="px-3 py-2 text-left w-20">Type</th>
                        <th className="px-3 py-2 text-left">Match</th>
                        <th className="px-3 py-2 text-left">Page</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(0, shown).map((r) => (
                        <ResultRow key={r.id} r={r} open={expanded === r.id} onToggle={() => setExpanded(expanded === r.id ? null : r.id)} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {filtered.length > shown && (
                <button className={`${btn} border border-gray-300 dark:border-gray-700`} onClick={() => setShown(shown + PAGE_SIZE)}>
                  Show more ({filtered.length - shown} left)
                </button>
              )}
            </div>
          )}

          {tab === 'pages' && (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-800 text-sm">
              {pages.map((p) => (
                <li key={p.url} className="px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <PageBadge status={p.status} />
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-mono text-xs break-all hover:underline">
                    {p.url}
                  </a>
                  <span className="text-xs text-gray-500 dark:text-gray-400">depth {p.depth}</span>
                  {p.matchCount > 0 && <span className="text-xs text-blue-600 dark:text-blue-400">{p.matchCount} match(es)</span>}
                  {(p.error || p.reason) && <span className="text-xs text-gray-500 dark:text-gray-400 w-full">{p.error ?? p.reason}</span>}
                </li>
              ))}
            </ul>
          )}

          {tab === 'log' && (
            <pre tabIndex={0} className="p-4 rounded-xl bg-gray-900 text-gray-100 text-xs overflow-x-auto max-h-96">
              {state.log.map((l) => `${new Date(l.t).toLocaleTimeString()}  ${l.level.toUpperCase().padEnd(5)}  ${l.message}`).join('\n') || 'No log entries yet.'}
            </pre>
          )}
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number | string; accent?: boolean }) {
  return (
    <div className="p-3 rounded-xl border border-gray-200 dark:border-gray-800">
      <div className={`text-xl font-semibold ${accent ? 'text-blue-600 dark:text-blue-400' : ''}`}>{value}</div>
      <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  running: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  stopping: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  completed: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  stopped: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  failed: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  done: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  crawling: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  queued: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  skipped: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
};

function StatusBadge({ status }: { status: string }) {
  return <span className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${STATUS_STYLES[status] ?? ''}`}>{status}</span>;
}

function PageBadge({ status }: { status: string }) {
  return <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium uppercase ${STATUS_STYLES[status] ?? STATUS_STYLES.failed}`}>{status}</span>;
}

function ResultRow({ r, open, onToggle }: { r: MatchResult; open: boolean; onToggle: () => void }) {
  const preview = r.kind === 'image' && typeof r.details.previewUrl === 'string' && /^https?:\/\//.test(r.details.previewUrl) ? r.details.previewUrl : null;
  return (
    <>
      <tr className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/30 cursor-pointer" onClick={onToggle}>
        <td className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">{r.seq}</td>
        <td className="px-3 py-2 text-xs">{r.kind}</td>
        <td className="px-3 py-2">
          <div className="flex items-center gap-2">
            {preview && <img src={preview} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-8 h-8 object-cover rounded border border-gray-200 dark:border-gray-700" />}
            {/* The row handles the click; the button makes it reachable by keyboard. */}
            <button type="button" aria-expanded={open} className="text-left break-all line-clamp-2 cursor-pointer">
              {r.match}
            </button>
          </div>
        </td>
        <td className="px-3 py-2">
          <a href={r.pageUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="font-mono text-xs break-all text-blue-600 dark:text-blue-400 hover:underline">
            {new URL(r.pageUrl).pathname || '/'}
          </a>
        </td>
      </tr>
      {open && (
        <tr className="bg-gray-50 dark:bg-gray-800/20">
          <td colSpan={4} className="px-3 py-3 space-y-2">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {r.pageTitle || 'Untitled'} · depth {r.depth} · <span className="font-mono break-all">{r.pageUrl}</span>
            </p>
            <pre tabIndex={0} className="text-xs whitespace-pre-wrap break-all">{JSON.stringify(r.details, null, 2)}</pre>
            {r.html && (
              <pre tabIndex={0} className="p-2 rounded bg-gray-900 text-gray-100 text-xs whitespace-pre-wrap break-all max-h-60 overflow-auto">{r.html}</pre>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
