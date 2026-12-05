/** URL normalisation, same-site checks, skip rules and trap detection. */

const TRACKING_PARAMS = new Set([
  'gclid', 'dclid', 'fbclid', 'msclkid', 'yclid', 'twclid', 'igshid', 'mc_cid', 'mc_eid', '_ga', '_gl', '_hsenc', '_hsmi',
  'ref', 'ref_src', 'spm', 'sessionid', 'session_id', 'sid', 'phpsessid', 'jsessionid', 'cfid', 'cftoken',
]);

const NON_HTML_EXT = new Set([
  // documents & data
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'csv', 'txt', 'json', 'xml', 'rss', 'atom', 'ics',
  // images
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg', 'ico', 'bmp', 'tif', 'tiff', 'heic',
  // media
  'mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'mp4', 'm4v', 'mov', 'avi', 'mkv', 'webm', 'wmv', 'flv',
  // archives & binaries
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'dmg', 'exe', 'msi', 'apk', 'iso', 'bin', 'deb', 'rpm',
  // assets
  'css', 'js', 'mjs', 'map', 'woff', 'woff2', 'ttf', 'otf', 'eot', 'wasm',
]);

/** Path segments that indicate auth, commerce or state-changing routes we must never request. */
const UNSAFE_SEGMENT =
  /^(log-?out|log-?off|sign-?out|log-?in|sign-?in|sign-?up|register|registration|auth|oauth2?|sso|cart|basket|bag|checkout|my-?account|account|accounts|admin|administrator|wp-admin|wp-login(\.php)?|user\/login|password|reset-?password|forgot-?password|lost-?password|delete|remove|destroy|unsubscribe|add-?to-?cart|wishlist|session|sessions|callback|cdn-cgi)$/i;

const UNSAFE_QUERY_KEYS = /^(action|do|cmd|add-to-cart|add_to_cart|remove_item|removeitem|delete|logout|login|token|nonce|_wpnonce|replytocom)$/i;
const UNSAFE_QUERY_VALUES = /^(delete|remove|logout|log-?out|sign-?out|destroy|add|add-?to-?cart|purge|login)$/i;

export interface UrlPolicyOptions {
  ignoreQuery: boolean;
  includeSubdomains: boolean;
}

function stripWww(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

/** Returns the canonical key for a URL, or null if it cannot be parsed or is not http(s). */
export function normalizeUrl(input: string | URL, opts: Pick<UrlPolicyOptions, 'ignoreQuery'>): string | null {
  let url: URL;
  try {
    url = typeof input === 'string' ? new URL(input) : new URL(input.toString());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  url.hash = '';
  url.username = '';
  url.password = '';
  url.hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  // URL already drops default ports (:80 for http, :443 for https).

  // Path: remove ;jsessionid=..., collapse duplicate slashes, drop index files and trailing slash.
  let path = url.pathname.replace(/;jsessionid=[^/]*/gi, '').replace(/\/{2,}/g, '/');
  path = path.replace(/\/index\.(html?|php|aspx?)$/i, '/');
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  // Decode percent-encoded unreserved characters so /%61bout == /about.
  path = path.replace(/%([0-9a-f]{2})/gi, (m, hex: string) => {
    const ch = String.fromCharCode(parseInt(hex, 16));
    return /[A-Za-z0-9\-._~]/.test(ch) ? ch : m.toUpperCase();
  });
  url.pathname = path || '/';

  if (opts.ignoreQuery) {
    url.search = '';
  } else {
    const params = [...url.searchParams.entries()].filter(([k]) => {
      const key = k.toLowerCase();
      return !key.startsWith('utm_') && !TRACKING_PARAMS.has(key);
    });
    params.sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
    url.search = params.length ? new URLSearchParams(params).toString() : '';
  }
  return url.toString();
}

/** Same-site check: identical host, www-equivalent, optional subdomains. Scheme may differ. */
export function isSameSite(candidate: URL, start: URL, includeSubdomains: boolean): boolean {
  if (candidate.protocol !== 'http:' && candidate.protocol !== 'https:') return false;
  const a = stripWww(candidate.hostname);
  const b = stripWww(start.hostname);
  if (a === b) {
    // Different ports on the same host are different sites (e.g. a dev server on :3000).
    const portA = candidate.port || (candidate.protocol === 'https:' ? '443' : '80');
    const portB = start.port || (start.protocol === 'https:' ? '443' : '80');
    if (portA === portB) return true;
    // http:80 <-> https:443 on the same host are the same site.
    return !candidate.port && !start.port;
  }
  return includeSubdomains && a.endsWith(`.${b}`);
}

export type SkipReason =
  | 'non-html file'
  | 'state-changing or login route'
  | 'possible crawl trap'
  | 'unsupported scheme';

/** Returns why a same-site URL must not be crawled, or null if it is fine. */
export function skipReason(url: URL): SkipReason | null {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'unsupported scheme';
  const path = url.pathname;
  const lastSegment = path.split('/').pop() ?? '';
  const dot = lastSegment.lastIndexOf('.');
  if (dot > 0) {
    const ext = lastSegment.slice(dot + 1).toLowerCase();
    if (NON_HTML_EXT.has(ext)) return 'non-html file';
  }
  const segments = path.split('/').filter(Boolean).map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  for (let i = 0; i < segments.length; i++) {
    if (UNSAFE_SEGMENT.test(segments[i])) return 'state-changing or login route';
    if (i > 0 && UNSAFE_SEGMENT.test(`${segments[i - 1]}/${segments[i]}`)) return 'state-changing or login route';
  }
  for (const [k, v] of url.searchParams) {
    if (UNSAFE_QUERY_KEYS.test(k) || UNSAFE_QUERY_VALUES.test(v)) return 'state-changing or login route';
  }
  if (isLikelyTrap(url, segments)) return 'possible crawl trap';
  return null;
}

export function isLikelyTrap(url: URL, segments = url.pathname.split('/').filter(Boolean)): boolean {
  if (url.toString().length > 2000) return true;
  if (segments.length > 25) return true;
  const counts = new Map<string, number>();
  for (const s of segments) {
    const n = (counts.get(s) ?? 0) + 1;
    if (n >= 3) return true;
    counts.set(s, n);
  }
  if (url.searchParams.size > 15) return true;
  return false;
}

/** Turn user input into a URL, adding https:// when no scheme is given. */
export function parseStartUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Please enter a website URL.');
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new Error('That does not look like a valid URL. Try something like https://example.com.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http:// and https:// websites can be crawled.');
  }
  url.hash = '';
  return url;
}
