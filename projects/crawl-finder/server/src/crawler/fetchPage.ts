import { safeGet, isRetryableError, RETRYABLE_STATUS, type HttpOptions, type HttpResponse } from './safeHttp.js';
import { sleep } from './rateLimiter.js';
import type { Renderer } from './renderer.js';

export class HttpStatusError extends Error {
  readonly code = 'HTTP_STATUS';
  constructor(readonly status: number) {
    super(describeStatus(status));
    this.name = 'HttpStatusError';
  }
}

export class NotHtmlError extends Error {
  readonly code = 'NOT_HTML';
  constructor(readonly contentType: string) {
    super(`Not an HTML page (${contentType || 'unknown content type'}).`);
    this.name = 'NotHtmlError';
  }
}

function describeStatus(status: number): string {
  const known: Record<number, string> = {
    400: 'Bad request',
    401: 'Requires login (401) — not bypassed',
    403: 'Access forbidden (403)',
    404: 'Page not found (404)',
    405: 'Method not allowed (405)',
    410: 'Page gone (410)',
    429: 'Rate limited by the site (429)',
    500: 'Server error (500)',
    502: 'Bad gateway (502)',
    503: 'Service unavailable (503)',
    504: 'Gateway timeout (504)',
  };
  return known[status] ?? `HTTP ${status}`;
}

export interface FetchedPage {
  finalUrl: string;
  status: number;
  contentType: string;
  html: string;
  rendered: boolean;
  renderError?: string;
  redirects: string[];
  attempts: number;
}

export interface FetchDeps {
  http: HttpOptions;
  retries: number;
  renderer: Renderer | null;
  signal?: AbortSignal;
  onRetry?: (attempt: number, reason: string) => void;
}

function retryAfterMs(res: HttpResponse): number | null {
  const v = res.headers['retry-after'];
  if (!v || Array.isArray(v)) return null;
  const secs = Number(v);
  if (Number.isFinite(secs)) return secs * 1000;
  const date = Date.parse(v);
  return Number.isFinite(date) ? date - Date.now() : null;
}

function backoff(attempt: number): number {
  return 500 * 2 ** attempt + Math.floor(Math.random() * 250);
}

/** Decode a response body using the charset from the header or a <meta charset>, defaulting to UTF-8. */
export function decodeHtml(body: Buffer, contentType: string): string {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) {
    const head = body.subarray(0, 2048).toString('latin1');
    charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(body);
  } catch {
    return new TextDecoder('utf-8').decode(body);
  }
}

function looksLikeHtml(contentType: string, body: Buffer): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) return true;
  if (ct) return false;
  const start = body.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  return start.startsWith('<!doctype html') || start.startsWith('<html');
}

/** Fetch one page (with retries), check it is HTML, and render it with JavaScript when a renderer is available. */
export async function fetchPage(url: string, deps: FetchDeps): Promise<FetchedPage> {
  let res: HttpResponse | null = null;
  let attempt = 0;
  for (; ; attempt++) {
    try {
      res = await safeGet(url, { ...deps.http, signal: deps.signal });
      if (RETRYABLE_STATUS.has(res.status) && attempt < deps.retries) {
        const wait = Math.min(30_000, Math.max(backoff(attempt), retryAfterMs(res) ?? 0));
        deps.onRetry?.(attempt + 1, `HTTP ${res.status}`);
        await sleep(wait, deps.signal);
        if (deps.signal?.aborted) break;
        continue;
      }
      break;
    } catch (err) {
      if (isRetryableError(err) && attempt < deps.retries && !deps.signal?.aborted) {
        deps.onRetry?.(attempt + 1, (err as Error).message);
        await sleep(backoff(attempt), deps.signal);
        continue;
      }
      throw err;
    }
  }
  if (!res) throw new Error('Request cancelled.');
  if (res.status >= 400) throw new HttpStatusError(res.status);
  if (res.status < 200 || res.status >= 300) throw new HttpStatusError(res.status);
  const contentType = String(res.headers['content-type'] ?? '');
  if (!looksLikeHtml(contentType, res.body)) throw new NotHtmlError(contentType.split(';')[0]);
  const staticHtml = decodeHtml(res.body, contentType);

  let html = staticHtml;
  let rendered = false;
  let renderError: string | undefined;
  if (deps.renderer) {
    try {
      html = await deps.renderer.render(res.url, staticHtml, deps.signal);
      rendered = true;
    } catch (err) {
      renderError = `JavaScript rendering failed, used static HTML instead: ${(err as Error).message.split('\n')[0]}`;
    }
  }
  return { finalUrl: res.url, status: res.status, contentType, html, rendered, renderError, redirects: res.redirects, attempts: attempt + 1 };
}
