import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import type { MatchResult, ResolvedMode, SearchMode } from '../types.js';
import { baseUrl } from './links.js';

export type ExtractedMatch = Pick<MatchResult, 'kind' | 'match' | 'details' | 'html'>;

const HTML_LIMIT = 5000;
const TEXT_LIMIT = 1000;
const CONTEXT_CHARS = 110;

const KNOWN_TAGS = new Set(
  (
    'a abbr address area article aside audio b blockquote body br button canvas caption cite code col dd del details dfn dialog div dl dt ' +
    'em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins kbd label legend li link ' +
    'main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q s samp script section select ' +
    'small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video wbr'
  ).split(' '),
);

const TAG_ALIASES: Record<string, string> = {
  image: 'img',
  images: 'img',
  photo: 'img',
  photos: 'img',
  picture: 'img',
  pictures: 'img',
  link: 'a',
  links: 'a',
  heading: 'h1, h2, h3, h4, h5, h6',
  headings: 'h1, h2, h3, h4, h5, h6',
  video: 'video',
  videos: 'video',
};

const META_WORDS = new Set(['meta', 'metadata', 'meta tags', 'metatags', 'seo', 'meta data']);

export interface ResolvedQuery {
  mode: ResolvedMode;
  /** For tag/selector modes: the selector to run. For text: the needle. */
  query: string;
  /** Human explanation of what will be searched, shown in the UI. */
  explanation: string;
}

export function isValidSelector(selector: string): boolean {
  try {
    cheerio.load('<div></div>')(selector);
    return true;
  } catch {
    return false;
  }
}

/** Decide how a query will be interpreted. Throws Error with a readable message when invalid. */
export function resolveQuery(rawQuery: string, mode: SearchMode): ResolvedQuery {
  const q = rawQuery.trim();
  if (!q) throw new Error('Please enter something to search for.');
  if (q.length > 200) throw new Error('The search query is too long (200 characters max).');
  const lower = q.toLowerCase();
  const tagMatch = /^<\s*([a-z][a-z0-9-]*)\s*\/?>$/i.exec(q);
  const bareTag = tagMatch ? tagMatch[1].toLowerCase() : lower;

  if (mode === 'meta') return { mode: 'meta', query: q, explanation: 'Page metadata: title, description, canonical, robots, Open Graph and Twitter tags.' };
  if (mode === 'text') return { mode: 'text', query: q, explanation: `Text occurrences of “${q}” (case-insensitive).` };
  if (mode === 'tag') {
    const tag = TAG_ALIASES[bareTag] ?? bareTag;
    if (!isValidSelector(tag) || !/^[a-z][a-z0-9-]*(\s*,\s*[a-z][a-z0-9-]*)*$/i.test(tag)) {
      throw new Error(`“${q}” is not a valid HTML tag name. Try img, a, h1 or meta.`);
    }
    return { mode: 'tag', query: tag, explanation: `All <${tag}> elements.` };
  }
  if (mode === 'selector') {
    if (!isValidSelector(q)) throw new Error(`“${q}” is not a valid CSS selector.`);
    return { mode: 'selector', query: q, explanation: `Elements matching the CSS selector ${q}.` };
  }

  // auto
  if (META_WORDS.has(lower)) return resolveQuery(q, 'meta');
  if (TAG_ALIASES[bareTag]) return resolveQuery(TAG_ALIASES[bareTag], TAG_ALIASES[bareTag].includes(',') ? 'selector' : 'tag');
  if (KNOWN_TAGS.has(bareTag)) return resolveQuery(bareTag, 'tag');
  const looksLikeSelector =
    /^[.#[]/.test(q) || // .class, #id, [attr]
    /^[a-z][a-z0-9-]*[.#[:]/i.test(q) || // div.card, a[href], li:first-child
    /^[a-z][a-z0-9-]*(\s*[>+~,]\s*[a-z.#[][^\s]*)+$/i.test(q) || // ul > li, h1, h2
    (/\s/.test(q) && q.split(/\s+/).every((p) => KNOWN_TAGS.has(p.toLowerCase()))); // "nav a"
  if (looksLikeSelector && isValidSelector(q)) return resolveQuery(q, 'selector');
  return resolveQuery(q, 'text');
}

// ---------------------------------------------------------------- helpers

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function clean(s: string | undefined | null): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

function absolutize(raw: string | undefined, base: string): string | null {
  const v = (raw ?? '').trim();
  if (!v) return null;
  if (/^data:/i.test(v)) return v.length > 200 ? `${v.slice(0, 60)}…` : v;
  try {
    return new URL(v, base).toString();
  } catch {
    return null;
  }
}

function parseSrcset(srcset: string | undefined, base: string): string[] {
  if (!srcset) return [];
  return srcset
    .split(/,\s+(?=\S)/)
    .map((part) => part.trim().split(/\s+/)[0])
    .map((u) => absolutize(u, base))
    .filter((u): u is string => !!u && !u.startsWith('data:'));
}

/** Short, readable CSS path like `main > section.pricing > div.card`. */
export function cssPath($: CheerioAPI, el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.type === 'tag' && parts.length < 5) {
    const name = node.tagName.toLowerCase();
    if (name === 'html' || name === 'body') break;
    const id = node.attribs?.id;
    if (id && /^[A-Za-z][\w-]*$/.test(id)) {
      parts.unshift(`${name}#${id}`);
      break;
    }
    const classes = (node.attribs?.class ?? '')
      .split(/\s+/)
      .filter((c) => /^[A-Za-z_-][\w-]*$/.test(c))
      .slice(0, 2);
    parts.unshift(classes.length ? `${name}.${classes.join('.')}` : name);
    node = node.parent && (node.parent as Element).type === 'tag' ? (node.parent as Element) : null;
  }
  return parts.join(' > ');
}

function describeParent(el: Element) {
  const p = el.parent as Element | null;
  if (!p || p.type !== 'tag') return null;
  return {
    tag: p.tagName.toLowerCase(),
    id: p.attribs?.id || undefined,
    classes: p.attribs?.class ? clean(p.attribs.class) : undefined,
  };
}

function attrs(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(el.attribs ?? {})) out[k] = truncate(v, 500);
  return out;
}

const LAZY_ATTRS = ['data-src', 'data-lazy-src', 'data-original', 'data-lazy', 'data-url', 'data-echo', 'data-img', 'data-hi-res-src'];
const PLACEHOLDER = /(^data:image\/(gif|svg|png);base64,.{0,200}$)|blank\.(gif|png)|placeholder|spacer\.gif|1x1|transparent\.(gif|png)/i;

function imageMatch($: CheerioAPI, el: Element, base: string): ExtractedMatch {
  const $el = $(el);
  const src = absolutize($el.attr('src'), base);
  const lazy: Record<string, string> = {};
  for (const a of LAZY_ATTRS) {
    const v = absolutize($el.attr(a), base);
    if (v) lazy[a] = v;
  }
  const srcset = parseSrcset($el.attr('srcset'), base);
  const dataSrcset = parseSrcset($el.attr('data-srcset') ?? $el.attr('data-lazy-srcset'), base);
  const pictureSources: string[] = [];
  const parent = el.parent as Element | null;
  if (parent?.type === 'tag' && parent.tagName.toLowerCase() === 'picture') {
    $(parent)
      .children('source')
      .each((_, s) => {
        pictureSources.push(...parseSrcset($(s).attr('srcset') ?? $(s).attr('data-srcset'), base));
      });
  }
  const candidates = [
    ...Object.values(lazy),
    src && !PLACEHOLDER.test(src) ? src : null,
    srcset.at(-1),
    dataSrcset.at(-1),
    pictureSources[0],
    src,
  ].filter((u): u is string => !!u && !u.startsWith('data:'));
  const previewUrl = candidates[0] ?? (src?.startsWith('data:') ? src : null);
  const altAttr = $el.attr('alt');
  const link = $el.closest('a[href]');
  const width = $el.attr('width');
  const height = $el.attr('height');
  const details = {
    src: src ?? null,
    previewUrl,
    lazySources: Object.keys(lazy).length ? lazy : undefined,
    srcset: srcset.length ? srcset : undefined,
    dataSrcset: dataSrcset.length ? dataSrcset : undefined,
    pictureSources: pictureSources.length ? pictureSources : undefined,
    alt: altAttr ?? null,
    missingAlt: altAttr === undefined,
    title: $el.attr('title') ?? null,
    width: width ?? null,
    height: height ?? null,
    loading: $el.attr('loading') ?? null,
    linkedTo: link.length ? absolutize(link.attr('href'), base) : null,
    parent: describeParent(el),
    broken: !previewUrl,
    brokenReason: !previewUrl ? 'No usable image URL (missing or empty src and no lazy-load source).' : undefined,
  };
  return {
    kind: 'image',
    match: previewUrl ?? '(image without a source URL)',
    details,
    html: truncate($.html(el), HTML_LIMIT),
  };
}

function linkMatch($: CheerioAPI, el: Element, base: string, pageUrl: string): ExtractedMatch {
  const $el = $(el);
  const href = absolutize($el.attr('href'), base);
  let internal: boolean | null = null;
  if (href && /^https?:/i.test(href)) {
    internal = new URL(href).hostname.replace(/^www\./, '') === new URL(pageUrl).hostname.replace(/^www\./, '');
  }
  const text = clean($el.text()) || clean($el.attr('aria-label')) || clean($el.find('img').attr('alt'));
  return {
    kind: 'link',
    match: href ?? ($el.attr('href') || '(empty href)'),
    details: {
      href,
      rawHref: $el.attr('href') ?? null,
      text: truncate(text, TEXT_LIMIT),
      title: $el.attr('title') ?? null,
      rel: $el.attr('rel') ?? null,
      target: $el.attr('target') ?? null,
      internal,
      path: cssPath($, el),
    },
    html: truncate($.html(el), HTML_LIMIT),
  };
}

function elementMatch($: CheerioAPI, el: Element, base: string, pageUrl: string): ExtractedMatch {
  const tag = el.tagName.toLowerCase();
  if (tag === 'img') return imageMatch($, el, base);
  if (tag === 'a' || tag === 'area') return linkMatch($, el, base, pageUrl);
  const $el = $(el);
  const text = clean($el.text());
  const attributes = attrs(el);
  // Make URL-ish attributes absolute for convenience.
  const urls: Record<string, string> = {};
  for (const a of ['href', 'src', 'poster', 'action', 'data-src', 'content']) {
    const v = $el.attr(a);
    if (v && (a !== 'content' || /^(https?:)?\/\//.test(v) || v.startsWith('/'))) {
      const abs = absolutize(v, base);
      if (abs) urls[a] = abs;
    }
  }
  const summaryAttr = attributes.id ? `#${attributes.id}` : attributes.class ? `.${clean(attributes.class).split(' ').join('.')}` : '';
  return {
    kind: 'element',
    match: text ? truncate(text, 160) : `<${tag}${summaryAttr ? ` ${summaryAttr}` : ''}>`,
    details: {
      tag,
      text: truncate(text, TEXT_LIMIT),
      attributes,
      urls: Object.keys(urls).length ? urls : undefined,
      path: cssPath($, el),
      childCount: $el.children().length,
    },
    html: truncate($.html(el), HTML_LIMIT),
  };
}

// ---------------------------------------------------------------- text search

const SKIP_TEXT_TAGS = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head', 'iframe', 'object', 'canvas']);
const INLINE_TAGS = new Set(
  'a abbr b bdi bdo br cite code data dfn em i kbd mark q s samp small span strong sub sup time u var wbr font label del ins big tt'.split(' '),
);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textMatches($: CheerioAPI, needle: string, pageTitle: string, max: number): ExtractedMatch[] {
  const out: ExtractedMatch[] = [];
  const re = new RegExp(escapeRegExp(needle), 'gi');

  const pushOccurrences = (text: string, element: { tag: string; path: string }, html?: string) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && out.length < max) {
      const start = m.index;
      const end = start + m[0].length;
      let before = text.slice(Math.max(0, start - CONTEXT_CHARS), start);
      let after = text.slice(end, end + CONTEXT_CHARS);
      if (start - CONTEXT_CHARS > 0) before = `…${before.replace(/^\S*\s/, '')}`;
      if (end + CONTEXT_CHARS < text.length) after = `${after.replace(/\s\S*$/, '')}…`;
      out.push({
        kind: 'text',
        match: m[0],
        details: {
          matchedText: m[0],
          contextBefore: before,
          contextAfter: after,
          context: `${before}${m[0]}${after}`,
          element: element.tag,
          path: element.path,
          pageTitle,
        },
        html,
      });
      if (m[0].length === 0) re.lastIndex++;
    }
  };

  // <title> counts as page text.
  const title = clean($('head > title').first().text() || $('title').first().text());
  if (title) pushOccurrences(title, { tag: 'title', path: 'head > title' });

  // Group text by nearest block-level element so inline markup does not split sentences.
  const blocks = new Map<Element, string[]>();
  const order: Element[] = [];
  const root = ($('body').get(0) ?? $.root().get(0)) as Element;
  const walk = (node: AnyNode, block: Element) => {
    for (const child of (node as Element).children ?? []) {
      if (child.type === 'text') {
        const arr = blocks.get(block);
        if (arr) arr.push((child as unknown as { data: string }).data);
        else {
          blocks.set(block, [(child as unknown as { data: string }).data]);
          order.push(block);
        }
      } else if (child.type === 'tag' || child.type === 'script' || child.type === 'style') {
        const el = child as Element;
        const name = el.tagName?.toLowerCase();
        if (!name || SKIP_TEXT_TAGS.has(name)) continue;
        if (el.attribs?.hidden !== undefined || el.attribs?.['aria-hidden'] === 'true') continue;
        if (INLINE_TAGS.has(name)) walk(el, block);
        else {
          const arr = blocks.get(block);
          if (arr) arr.push(' ');
          walk(el, el);
          if (arr) arr.push(' ');
        }
      }
    }
  };
  if (root) walk(root, root);
  for (const el of order) {
    if (out.length >= max) break;
    const text = clean(blocks.get(el)!.join(''));
    if (!text || !re.test(text)) continue;
    const tag = el.type === 'tag' ? el.tagName.toLowerCase() : 'body';
    pushOccurrences(text, { tag, path: el.type === 'tag' ? cssPath($, el) || tag : 'body' }, el.type === 'tag' ? truncate($.html(el), HTML_LIMIT) : undefined);
  }
  return out;
}

// ---------------------------------------------------------------- metadata

function metaMatch($: CheerioAPI, base: string, pageTitle: string): ExtractedMatch {
  const openGraph: Record<string, string> = {};
  const twitter: Record<string, string> = {};
  const other: Record<string, string> = {};
  let description: string | null = null;
  let keywords: string | null = null;
  let robots: string | null = null;
  let viewport: string | null = null;
  let author: string | null = null;
  let charset: string | null = null;
  $('meta').each((_, el) => {
    const $m = $(el);
    if ($m.attr('charset')) charset = $m.attr('charset')!;
    const key = ($m.attr('property') ?? $m.attr('name') ?? $m.attr('itemprop') ?? $m.attr('http-equiv') ?? '').trim();
    const content = $m.attr('content');
    if (!key || content === undefined) return;
    const k = key.toLowerCase();
    const value = truncate(content.trim(), 1000);
    if (k.startsWith('og:') || k.startsWith('article:') || k.startsWith('product:')) openGraph[k] = value;
    else if (k.startsWith('twitter:')) twitter[k] = value;
    else if (k === 'description') description = value;
    else if (k === 'keywords') keywords = value;
    else if (k === 'robots' || k === 'googlebot') robots = robots ? `${robots}; ${value}` : value;
    else if (k === 'viewport') viewport = value;
    else if (k === 'author') author = value;
    else if (k === 'content-type' && !charset) {
      const cs = /charset=([\w-]+)/i.exec(value);
      if (cs) charset = cs[1];
      other[k] = value;
    } else other[k] = value;
  });
  const canonicalRaw = $('link[rel~="canonical"]').first().attr('href');
  const alternates: { hreflang: string; href: string | null }[] = [];
  $('link[rel~="alternate"][hreflang]').each((_, el) => {
    alternates.push({ hreflang: $(el).attr('hreflang')!, href: absolutize($(el).attr('href'), base) });
  });
  const icon = $('link[rel~="icon"]').first().attr('href');
  const details = {
    title: pageTitle || null,
    description,
    keywords,
    canonical: absolutize(canonicalRaw, base),
    robots,
    viewport,
    charset,
    language: $('html').attr('lang') ?? null,
    author,
    icon: absolutize(icon, base),
    openGraph: Object.keys(openGraph).length ? openGraph : undefined,
    twitter: Object.keys(twitter).length ? twitter : undefined,
    alternates: alternates.length ? alternates : undefined,
    other: Object.keys(other).length ? other : undefined,
  };
  const headHtml = $('head').length ? $('head').html() ?? '' : '';
  const metaHtml = headHtml
    .split(/(?=<)/)
    .filter((t) => /^<(title|meta|link\s[^>]*rel=["']?(canonical|alternate|icon))/i.test(t))
    .join('\n');
  return {
    kind: 'meta',
    match: pageTitle || description || '(no title)',
    details,
    html: truncate(metaHtml, HTML_LIMIT),
  };
}

// ---------------------------------------------------------------- entry point

export function pageTitle($: CheerioAPI): string {
  return clean($('head > title').first().text() || $('title').first().text() || $('meta[property="og:title"]').attr('content') || $('h1').first().text());
}

export function extractMatches($: CheerioAPI, pageUrl: string, resolved: ResolvedQuery, max: number): ExtractedMatch[] {
  const base = baseUrl($, pageUrl);
  const title = pageTitle($);
  switch (resolved.mode) {
    case 'meta':
      return [metaMatch($, base, title)];
    case 'text':
      return textMatches($, resolved.query, title, max);
    case 'tag':
    case 'selector': {
      const out: ExtractedMatch[] = [];
      let nodes;
      try {
        nodes = $(resolved.query);
      } catch {
        return [];
      }
      nodes.each((_, el) => {
        if (out.length >= max) return false;
        if (el.type !== 'tag' && el.type !== 'script' && el.type !== 'style') return;
        out.push(elementMatch($, el as Element, base, pageUrl));
      });
      return out;
    }
  }
}
