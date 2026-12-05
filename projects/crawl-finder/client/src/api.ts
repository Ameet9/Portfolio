import type { CrawlOptions, ResolvedMode, SearchMode } from './types';

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

export interface StartRequest {
  url: string;
  query: string;
  mode: SearchMode;
  options: Partial<CrawlOptions>;
}

export interface StartResponse {
  id: string;
  mode: ResolvedMode;
  query: string;
  explanation: string;
  startUrl: string;
}

export interface ServerConfig {
  defaults: Omit<CrawlOptions, 'ignoreQuery' | 'includeSubdomains'>;
  limits: { maxPages: number; maxDepth: number; concurrency: number };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new Error('Cannot reach the Crawl Finder server. Is it running?');
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
  return body as T;
}

export const api = {
  start: (req: StartRequest) => request<StartResponse>('/api/crawls', { method: 'POST', body: JSON.stringify(req) }),
  stop: (id: string) => request<{ ok: boolean }>(`/api/crawls/${id}/stop`, { method: 'POST' }),
  preview: (query: string, mode: SearchMode) =>
    request<{ mode: ResolvedMode; query: string; explanation: string }>('/api/crawls/preview', { method: 'POST', body: JSON.stringify({ query, mode }) }),
  config: () => request<ServerConfig>('/api/config'),
  eventsUrl: (id: string) => `${API_BASE}/api/crawls/${id}/events`,
  exportUrl: (id: string, format: 'json' | 'csv') => `${API_BASE}/api/crawls/${id}/export?format=${format}`,
};
