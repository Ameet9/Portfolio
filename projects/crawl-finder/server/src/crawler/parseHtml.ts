import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { adapter } from 'parse5-htmlparser2-tree-adapter';

/** Browsers cap the DOM at about 512 nested elements, so no real page needs more. */
export const MAX_DOM_DEPTH = 512;

export class TooDeepError extends Error {
  readonly code = 'TOO_DEEP';
  constructor() {
    super(`The page nests elements more than ${MAX_DOM_DEPTH} levels deep, so it was not parsed.`);
    this.name = 'TooDeepError';
  }
}

/**
 * Parse a page we do not trust. HTML parsing and tree searches take quadratic time (or overflow
 * the stack) on very deep trees, and a synchronous parse cannot be interrupted by the crawl's
 * time budget, so parsing stops as soon as the tree gets deeper than MAX_DOM_DEPTH.
 */
export function parseHtml(html: string): CheerioAPI {
  const depths = new WeakMap<object, number>();
  const place = (parent: object, child: object) => {
    const depth = (depths.get(parent) ?? 0) + 1;
    if (depth > MAX_DOM_DEPTH) throw new TooDeepError();
    depths.set(child, depth);
  };
  const treeAdapter: typeof adapter = {
    ...adapter,
    appendChild(parent, child) {
      place(parent, child);
      adapter.appendChild(parent, child);
    },
    insertBefore(parent, child, reference) {
      place(parent, child);
      adapter.insertBefore(parent, child, reference);
    },
    setTemplateContent(template, content) {
      place(template, content);
      adapter.setTemplateContent(template, content);
    },
  };
  return cheerio.load(html, { treeAdapter });
}
