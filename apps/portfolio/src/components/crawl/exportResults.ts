// Client-side JSON/CSV export (the online API keeps nothing after a crawl ends).
// CSV rules mirror projects/crawl-finder/server/src/export.ts.
import type { CrawlState, MatchResult } from './useOnlineCrawl';

/** Neutralise spreadsheet formula injection and quote a CSV field. */
export function csvField(value: unknown): string {
  let s = value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function resultsToCsv(results: MatchResult[]): string {
  const header = ['#', 'page_url', 'page_title', 'depth', 'type', 'match', 'details_json', 'html'];
  const lines = [header.join(',')];
  for (const r of results) {
    lines.push([r.seq, r.pageUrl, r.pageTitle, r.depth, r.kind, r.match, JSON.stringify(r.details), r.html ?? ''].map(csvField).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function fileName(state: CrawlState, ext: string): string {
  const host = state.start ? new URL(state.start.startUrl).hostname.replace(/[^a-z0-9.-]/gi, '_') : 'site';
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `crawl-${host}-${stamp}.${ext}`;
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(state: CrawlState) {
  download(fileName(state, 'csv'), 'text/csv;charset=utf-8', resultsToCsv(state.results));
}

export function exportJson(state: CrawlState) {
  const body = {
    exportedAt: new Date().toISOString(),
    crawl: { ...state.start, status: state.job?.status, warnings: state.job?.warnings },
    stats: state.stats,
    results: state.results,
    pages: Object.values(state.pages),
  };
  download(fileName(state, 'json'), 'application/json', JSON.stringify(body, null, 2));
}
