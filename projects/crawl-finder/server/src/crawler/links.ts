import type { CheerioAPI } from 'cheerio';

const IGNORED_SCHEMES = /^(mailto|tel|sms|javascript|data|blob|file|ftp|about|chrome|intent|whatsapp|skype|callto|geo|market|itms|fb|twitter):/i;

/** Returns the base URL for resolving relative links (honours <base href>). */
export function baseUrl($: CheerioAPI, pageUrl: string): string {
  const href = $('base[href]').first().attr('href');
  if (href) {
    try {
      return new URL(href, pageUrl).toString();
    } catch {
      /* ignore invalid base */
    }
  }
  return pageUrl;
}

/** Extract absolute http(s) link URLs from anchors and image maps. Deduplicated, in document order. */
export function extractLinks($: CheerioAPI, pageUrl: string): URL[] {
  const base = baseUrl($, pageUrl);
  const out: URL[] = [];
  const seen = new Set<string>();
  $('a[href], area[href]').each((_, el) => {
    const raw = ($(el).attr('href') ?? '').trim();
    if (!raw || raw.startsWith('#') || IGNORED_SCHEMES.test(raw)) return;
    // Links marked as downloads are not pages.
    if ($(el).is('[download]')) return;
    let url: URL;
    try {
      url = new URL(raw, base);
    } catch {
      return;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    url.hash = '';
    const key = url.toString();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(url);
  });
  return out;
}
