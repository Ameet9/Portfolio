import type { CrawlSnapshot, MatchResult } from './types.js';

/** Neutralise spreadsheet formula injection and quote a CSV field. */
export function csvField(value: unknown): string {
  let s = value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function flatten(details: Record<string, unknown>, prefix = ''): string[] {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(details)) {
    if (v === undefined || v === null || v === '') continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'object' && !Array.isArray(v)) parts.push(...flatten(v as Record<string, unknown>, key));
    else parts.push(`${key}: ${Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ') : String(v)}`);
  }
  return parts;
}

export function resultsToCsv(results: MatchResult[]): string {
  const header = ['#', 'page_url', 'page_title', 'depth', 'type', 'match', 'extracted_information', 'details_json', 'html'];
  const lines = [header.join(',')];
  for (const r of results) {
    lines.push(
      [r.seq, r.pageUrl, r.pageTitle, r.depth, r.kind, r.match, flatten(r.details).join(' | '), JSON.stringify(r.details), r.html ?? '']
        .map(csvField)
        .join(','),
    );
  }
  // BOM so Excel opens UTF-8 correctly.
  return `﻿${lines.join('\r\n')}\r\n`;
}

export function snapshotToJson(s: CrawlSnapshot): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      crawl: { startUrl: s.job.startUrl, query: s.job.query, mode: s.job.mode, status: s.job.status, options: s.job.options, warnings: s.job.warnings },
      stats: { ...s.stats, currentUrls: undefined },
      results: s.results,
      pages: s.pages,
    },
    null,
    2,
  );
}
