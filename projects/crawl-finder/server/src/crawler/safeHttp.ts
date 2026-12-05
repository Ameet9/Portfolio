import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import zlib from 'node:zlib';
import type { LookupFunction } from 'node:net';
import { assertAllowedAddress, assertAllowedUrl, BlockedError, type SsrfPolicy } from './ssrf.js';

export class TimeoutError extends Error {
  readonly code = 'TIMEOUT';
  constructor(message = 'The request timed out.') {
    super(message);
    this.name = 'TimeoutError';
  }
}
export class TooLargeError extends Error {
  readonly code = 'TOO_LARGE';
  constructor(limit: number) {
    super(`The response is larger than the ${Math.round(limit / 1024 / 1024)} MB limit.`);
    this.name = 'TooLargeError';
  }
}
export class NetworkError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}
export class AbortedError extends Error {
  readonly code = 'ABORTED';
  constructor() {
    super('The request was cancelled.');
    this.name = 'AbortedError';
  }
}
export class RedirectError extends Error {
  readonly code = 'REDIRECT';
  constructor(message: string) {
    super(message);
    this.name = 'RedirectError';
  }
}

export interface HttpOptions {
  policy: SsrfPolicy;
  timeoutMs: number;
  maxBytes: number;
  maxRedirects: number;
  userAgent: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Called before following each redirect. Throw to refuse the redirect. */
  onRedirect?: (from: URL, to: URL) => void;
}

export interface HttpResponse {
  url: string;
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  redirects: string[];
}

/**
 * DNS lookup that validates every resolved address and hands only validated
 * addresses to the socket, so the connection goes to exactly what was checked
 * (no DNS-rebinding window between check and connect).
 */
function guardedLookup(policy: SsrfPolicy): LookupFunction {
  return (hostname, options, callback) => {
    dns.lookup(hostname, { all: true, verbatim: true, family: options.family ?? 0 }, (err, addresses) => {
      if (err) return callback(err, '', 0);
      if (!addresses.length) return callback(new NetworkError(`Could not resolve ${hostname}.`, 'ENOTFOUND'), '', 0);
      try {
        for (const a of addresses) assertAllowedAddress(a.address, policy);
      } catch (e) {
        return callback(e as NodeJS.ErrnoException, '', 0);
      }
      if (options.all) {
        (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, addresses);
      } else {
        callback(null, addresses[0].address, addresses[0].family);
      }
    });
  };
}

const NETWORK_MESSAGES: Record<string, string> = {
  ENOTFOUND: 'The domain name could not be found.',
  EAI_AGAIN: 'DNS lookup failed temporarily.',
  ECONNREFUSED: 'The server refused the connection.',
  ECONNRESET: 'The connection was reset by the server.',
  ETIMEDOUT: 'The connection timed out.',
  EHOSTUNREACH: 'The host is unreachable.',
  ENETUNREACH: 'The network is unreachable.',
  CERT_HAS_EXPIRED: 'The site’s TLS certificate has expired.',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'The site uses a self-signed TLS certificate.',
  ERR_TLS_CERT_ALTNAME_INVALID: 'The site’s TLS certificate does not match its domain.',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The site’s TLS certificate could not be verified.',
};

function toError(err: unknown): Error {
  if (err instanceof BlockedError || err instanceof TimeoutError || err instanceof TooLargeError || err instanceof AbortedError) {
    return err;
  }
  const e = err as NodeJS.ErrnoException;
  const code = e?.code ?? 'ENETWORK';
  return new NetworkError(NETWORK_MESSAGES[code] ?? e?.message ?? 'Network error.', code);
}

function decoder(encoding: string | undefined): NodeJS.ReadWriteStream | null {
  switch ((encoding ?? '').trim().toLowerCase()) {
    case 'gzip':
    case 'x-gzip':
      return zlib.createGunzip();
    case 'deflate':
      return zlib.createInflate();
    case 'br':
      return zlib.createBrotliDecompress();
    default:
      return null;
  }
}

function requestOnce(url: URL, opts: HttpOptions): Promise<Omit<HttpResponse, 'redirects' | 'url'>> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(new AbortedError());
    const mod = url.protocol === 'https:' ? https : http;
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      fn();
    };
    const req = mod.request(
      url,
      {
        method: 'GET',
        lookup: guardedLookup(opts.policy),
        agent: false,
        headers: {
          'User-Agent': opts.userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.8',
          'Accept-Encoding': 'gzip, deflate, br',
          ...opts.headers,
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        // Redirect bodies are irrelevant; skip reading them.
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return finish(() => resolve({ status, headers: res.headers, body: Buffer.alloc(0) }));
        }
        const declared = Number(res.headers['content-length']);
        if (Number.isFinite(declared) && declared > opts.maxBytes) {
          res.destroy();
          return finish(() => reject(new TooLargeError(opts.maxBytes)));
        }
        const dec = decoder(res.headers['content-encoding'] as string | undefined);
        const stream: NodeJS.ReadableStream = dec ? res.pipe(dec) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > opts.maxBytes) {
            res.destroy();
            finish(() => reject(new TooLargeError(opts.maxBytes)));
            return;
          }
          chunks.push(chunk);
        });
        stream.on('end', () => finish(() => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) })));
        stream.on('error', (err) => finish(() => reject(toError(err))));
        res.on('error', (err) => finish(() => reject(toError(err))));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      finish(() => reject(new TimeoutError(`No response within ${Math.round(opts.timeoutMs / 1000)} s.`)));
    }, opts.timeoutMs);
    const onAbort = () => {
      req.destroy();
      finish(() => reject(new AbortedError()));
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    req.on('error', (err) => finish(() => reject(toError(err))));
    req.end();
  });
}

/** GET a URL through the SSRF guard, following redirects manually (each hop re-validated). */
export async function safeGet(rawUrl: string, opts: HttpOptions): Promise<HttpResponse> {
  let url = assertAllowedUrl(rawUrl, opts.policy);
  const redirects: string[] = [];
  for (let hop = 0; ; hop++) {
    const res = await requestOnce(url, opts);
    const location = res.headers.location;
    if (res.status >= 300 && res.status < 400 && location) {
      if (hop >= opts.maxRedirects) throw new RedirectError(`Too many redirects (more than ${opts.maxRedirects}).`);
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new RedirectError(`The server sent an invalid redirect location "${location}".`);
      }
      next.hash = '';
      next = assertAllowedUrl(next, opts.policy);
      opts.onRedirect?.(url, next);
      redirects.push(url.toString());
      url = next;
      continue;
    }
    return { ...res, url: url.toString(), redirects };
  }
}

export function isRetryableError(err: unknown): boolean {
  if (err instanceof TimeoutError) return true;
  if (err instanceof NetworkError) {
    return ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE', 'ECONNABORTED', 'ENETWORK', 'ECONNREFUSED'].includes(err.code);
  }
  return false;
}

export const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
