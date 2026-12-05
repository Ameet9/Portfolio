import { useMemo, useState } from 'react';
import { AlertTriangle, ExternalLink, ImageOff } from 'lucide-react';
import type { MatchResult } from '../types';
import { Button, CopyButton, cx, shortUrl } from './ui';

function GalleryCard({ r, origin, count }: { r: MatchResult; origin: string; count: number }) {
  const d = r.details as Record<string, unknown>;
  const src = typeof d.previewUrl === 'string' ? d.previewUrl : null;
  const [failed, setFailed] = useState(!src || d.broken === true);
  const alt = typeof d.alt === 'string' ? d.alt : null;
  return (
    <figure className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03]">
      <div className="relative aspect-[4/3] bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        {!failed && src ? (
          <img src={src} alt={alt ?? ''} referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-contain p-2" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400">
            <ImageOff className="h-7 w-7" />
            <span className="text-xs font-medium">{src ? 'Image failed to load' : 'No image URL'}</span>
          </div>
        )}
        {count > 1 && <span className="absolute top-2 right-2 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[11px] font-medium text-white">on {count} pages</span>}
      </div>
      <figcaption className="flex flex-1 flex-col gap-1.5 border-t border-slate-100 p-3 text-xs">
        {alt ? (
          <p className="line-clamp-2 font-medium text-slate-800" title={alt}>{alt}</p>
        ) : (
          <p className="flex items-center gap-1 font-medium text-amber-700">
            <AlertTriangle className="h-3.5 w-3.5" /> {d.missingAlt ? 'Missing alt attribute' : 'Empty alt text'}
          </p>
        )}
        {src && (
          <div className="flex items-center gap-1">
            <a href={src} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-mono text-slate-500 hover:text-indigo-600" title={src}>{shortUrl(src)}</a>
            <CopyButton text={src} label="Copy image URL" />
          </div>
        )}
        <a href={r.pageUrl} target="_blank" rel="noopener noreferrer" className="mt-auto flex items-center gap-1 truncate text-slate-500 hover:text-indigo-600" title={r.pageUrl}>
          <ExternalLink className="h-3 w-3 shrink-0" />
          <span className="truncate">Found on {shortUrl(r.pageUrl, origin)}</span>
        </a>
      </figcaption>
    </figure>
  );
}

export function ImageGallery({ results, origin }: { results: MatchResult[]; origin: string }) {
  const [unique, setUnique] = useState(true);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [limit, setLimit] = useState(60);
  const images = useMemo(() => results.filter((r) => r.kind === 'image'), [results]);
  const items = useMemo(() => {
    let list = images;
    if (issuesOnly) list = list.filter((r) => r.details.broken || !r.details.alt);
    if (!unique) return list.map((r) => ({ r, count: 1 }));
    const groups = new Map<string, { r: MatchResult; count: number }>();
    for (const r of list) {
      const key = String(r.details.previewUrl ?? `none-${r.id}`);
      const g = groups.get(key);
      if (g) g.count++;
      else groups.set(key, { r, count: 1 });
    }
    return [...groups.values()];
  }, [images, unique, issuesOnly]);

  const chip = (on: boolean, label: string, fn: () => void) => (
    <button type="button" onClick={fn} className={cx('rounded-full border px-3 py-1 text-xs font-medium transition', on ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>
      {label}
    </button>
  );

  return (
    <div className="p-3 sm:p-4">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {chip(unique, 'Unique images', () => setUnique(!unique))}
        {chip(issuesOnly, 'Broken or missing alt', () => setIssuesOnly(!issuesOnly))}
        <span className="ml-auto text-xs text-slate-500 tabular-nums">{items.length.toLocaleString()} image{items.length === 1 ? '' : 's'}</span>
      </div>
      {items.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">No images match these filters.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {items.slice(0, limit).map(({ r, count }) => (
            <GalleryCard key={r.id} r={r} origin={origin} count={count} />
          ))}
        </div>
      )}
      {items.length > limit && (
        <div className="mt-4 flex justify-center">
          <Button onClick={() => setLimit(limit + 60)}>Show more</Button>
        </div>
      )}
    </div>
  );
}
