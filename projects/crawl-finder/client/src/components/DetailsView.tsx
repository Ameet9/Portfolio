import type { MatchResult } from '../types';

const LABELS: Record<string, string> = {
  src: 'Image URL (src)', previewUrl: 'Best image URL', lazySources: 'Lazy-load sources', srcset: 'srcset', dataSrcset: 'data-srcset',
  pictureSources: '<picture> sources', alt: 'Alt text', missingAlt: 'Missing alt attribute', title: 'Title', width: 'Width', height: 'Height',
  loading: 'Loading', linkedTo: 'Links to', parent: 'Parent element', broken: 'Broken', brokenReason: 'Why broken', href: 'URL', rawHref: 'Raw href',
  text: 'Text', rel: 'rel', target: 'target', internal: 'Internal link', path: 'Element path', tag: 'Tag', attributes: 'Attributes', urls: 'URLs',
  childCount: 'Child elements', matchedText: 'Matched text', context: 'Context', element: 'Element', pageTitle: 'Page title', description: 'Meta description',
  keywords: 'Keywords', canonical: 'Canonical URL', robots: 'Robots', viewport: 'Viewport', charset: 'Charset', language: 'Language', author: 'Author',
  icon: 'Icon', openGraph: 'Open Graph', twitter: 'Twitter', alternates: 'hreflang alternates', other: 'Other meta tags',
};

const HIDDEN = new Set(['contextBefore', 'contextAfter']);

function isUrl(v: string) {
  return /^https?:\/\//i.test(v);
}

function Value({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400 italic">none</span>;
  if (typeof value === 'boolean') return <span className={value ? 'text-slate-900' : 'text-slate-500'}>{value ? 'Yes' : 'No'}</span>;
  if (typeof value === 'string') {
    if (isUrl(value))
      return (
        <a href={value} target="_blank" rel="noopener noreferrer" className="break-all text-indigo-600 hover:underline">
          {value}
        </a>
      );
    return <span className="break-words whitespace-pre-wrap">{value}</span>;
  }
  if (typeof value === 'number') return <span className="tabular-nums">{value}</span>;
  if (Array.isArray(value)) {
    return (
      <ul className="space-y-0.5">
        {value.map((v, i) => (
          <li key={i}>
            <Value value={typeof v === 'object' && v !== null ? Object.values(v).join(' → ') : v} />
          </li>
        ))}
      </ul>
    );
  }
  if (typeof value === 'object') {
    return (
      <dl className="grid grid-cols-[minmax(80px,auto)_1fr] gap-x-3 gap-y-0.5">
        {Object.entries(value as Record<string, unknown>)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-mono text-xs text-slate-500">{k}</dt>
              <dd className="min-w-0 text-xs">
                <Value value={v} />
              </dd>
            </div>
          ))}
      </dl>
    );
  }
  return <span>{String(value)}</span>;
}

export function DetailsView({ result }: { result: MatchResult }) {
  const d = result.details;
  return (
    <div className="space-y-4">
      {result.kind === 'text' && (
        <blockquote className="rounded-xl border-l-4 border-indigo-300 bg-indigo-50/40 px-4 py-3 text-sm leading-relaxed text-slate-700">
          {String(d.contextBefore ?? '')}
          <mark className="rounded bg-amber-200/80 px-0.5 text-slate-900">{String(d.matchedText ?? '')}</mark>
          {String(d.contextAfter ?? '')}
        </blockquote>
      )}
      {result.kind === 'image' && typeof d.previewUrl === 'string' && (
        <img src={d.previewUrl} alt={String(d.alt ?? '')} referrerPolicy="no-referrer" loading="lazy" className="max-h-48 rounded-lg border border-slate-200 bg-slate-50 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
      )}
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[180px_1fr]">
        {Object.entries(d)
          .filter(([k, v]) => !HIDDEN.has(k) && v !== undefined)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase sm:pt-0.5">{LABELS[k] ?? k}</dt>
              <dd className="min-w-0 text-slate-800">
                <Value value={v} />
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
