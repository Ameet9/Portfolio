import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Globe, Loader2, Search, Settings2, Sparkles } from 'lucide-react';
import { api, type ServerConfig, type StartRequest } from '../api';
import type { CrawlOptions, SearchMode } from '../types';
import { Button, cx } from './ui';

const MODES: { value: SearchMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Detect from the query' },
  { value: 'tag', label: 'HTML tag', hint: 'e.g. img, h1, a' },
  { value: 'text', label: 'Text', hint: 'Words or phrases' },
  { value: 'selector', label: 'CSS selector', hint: 'e.g. .product-card' },
  { value: 'meta', label: 'Metadata', hint: 'Title, description, OG' },
];

const EXAMPLES = ['img', 'image', 'h1', 'a', 'meta', 'pricing', '.product-card'];

const FALLBACK: CrawlOptions = { maxPages: 200, maxDepth: 6, concurrency: 3, delayMs: 250, renderJs: true, ignoreQuery: false, includeSubdomains: false };

export function SearchForm({ onStart, busy, error }: { onStart: (req: StartRequest) => void; busy: boolean; error: string | null }) {
  const [url, setUrl] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('auto');
  const [options, setOptions] = useState<CrawlOptions>(FALLBACK);
  const [limits, setLimits] = useState<ServerConfig['limits']>({ maxPages: 2000, maxDepth: 20, concurrency: 8 });
  const [advanced, setAdvanced] = useState(false);
  const [preview, setPreview] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    api.config().then(
      (c) => {
        setOptions((o) => ({ ...o, ...c.defaults }));
        setLimits(c.limits);
      },
      () => undefined,
    );
  }, []);

  // Live explanation of how the query will be interpreted.
  useEffect(() => {
    if (!query.trim()) return setPreview(null);
    const t = setTimeout(() => {
      api.preview(query, mode).then(
        (r) => setPreview({ text: r.explanation, error: false }),
        (e: Error) => setPreview({ text: e.message, error: true }),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [query, mode]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !query.trim()) return;
    onStart({ url: url.trim(), query: query.trim(), mode, options });
  };

  const num = (key: 'maxPages' | 'maxDepth' | 'concurrency' | 'delayMs', label: string, min: number, max: number, suffix?: string) => (
    <label className="block">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="relative mt-1">
        <input
          type="number"
          min={min}
          max={max}
          value={options[key]}
          onChange={(e) => setOptions({ ...options, [key]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })}
          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums shadow-xs outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
        />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">{suffix}</span>}
      </div>
    </label>
  );

  const toggle = (key: 'renderJs' | 'ignoreQuery' | 'includeSubdomains', label: string, help: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2 hover:bg-slate-50">
      <input type="checkbox" checked={options[key]} onChange={(e) => setOptions({ ...options, [key]: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-indigo-600" />
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        <span className="block text-xs text-slate-500">{help}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={submit} className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xl shadow-slate-900/[0.04] sm:p-6">
      <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Website URL</span>
          <div className="relative">
            <Globe className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              inputMode="url"
              autoComplete="url"
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/50 pr-4 pl-12 text-[15px] shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              required
            />
          </div>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Find</span>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="img, pricing, .product-card…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/50 pr-4 pl-12 text-[15px] shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              required
              maxLength={200}
            />
          </div>
        </label>
      </div>

      <div className="mt-4">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Search mode</span>
        <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-100/80 p-1" role="radiogroup" aria-label="Search mode">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={mode === m.value}
              title={m.hint}
              onClick={() => setMode(m.value)}
              className={cx(
                'flex-1 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition',
                mode === m.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className={cx('mt-2 flex min-h-5 items-center gap-1.5 text-xs', preview?.error ? 'text-rose-600' : 'text-slate-500')}>
          {preview && (
            <>
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              {preview.error ? preview.text : <>Will search for: {preview.text}</>}
            </>
          )}
        </p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">Try:</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setQuery(ex);
              setMode('auto');
            }}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
          >
            {ex}
          </button>
        ))}
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <button type="button" onClick={() => setAdvanced(!advanced)} className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" aria-expanded={advanced}>
          <Settings2 className="h-4 w-4" /> Advanced settings
          <ChevronDown className={cx('h-4 w-4 transition-transform', advanced && 'rotate-180')} />
        </button>
        {advanced && (
          <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr]">
            <div className="grid grid-cols-2 gap-3">
              {num('maxPages', 'Max pages', 1, limits.maxPages)}
              {num('maxDepth', 'Max depth', 0, limits.maxDepth, 'levels')}
              {num('concurrency', 'Concurrency', 1, limits.concurrency, 'pages')}
              {num('delayMs', 'Delay between requests', 0, 10000, 'ms')}
            </div>
            <div className="space-y-1">
              {toggle('renderJs', 'Render JavaScript', 'Use a headless browser so content and links added by scripts are found.')}
              {toggle('ignoreQuery', 'Ignore query strings', 'Treat /page?a=1 and /page?a=2 as the same page.')}
              {toggle('includeSubdomains', 'Include subdomains', 'Also crawl blog.example.com when starting at example.com.')}
            </div>
          </div>
        )}
      </div>

      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}

      <Button type="submit" variant="primary" size="lg" className="mt-5 w-full" disabled={busy || !url.trim() || !query.trim()}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
        {busy ? 'Starting…' : 'Start crawling'}
      </Button>
    </form>
  );
}
