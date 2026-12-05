import type { Browser, BrowserContext, Page, Route } from 'playwright';
import { safeGet, type HttpOptions } from './safeHttp.js';

let browserPromise: Promise<Browser> | null = null;

async function launch(): Promise<Browser> {
  const { chromium } = await import('playwright');
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--disable-dev-shm-usage', '--no-first-run', '--disable-extensions'],
  });
  browser.on('disconnected', () => {
    browserPromise = null;
  });
  return browser;
}

/** Shared headless Chromium, launched lazily on first use. */
export function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = launch().catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  const p = browserPromise;
  browserPromise = null;
  if (p) await (await p).close().catch(() => undefined);
}

export async function isPlaywrightAvailable(): Promise<boolean> {
  try {
    await getBrowser();
    return true;
  } catch {
    return false;
  }
}

/** Resource types that are never needed to discover links or extract content. */
const ABORT_TYPES = new Set(['image', 'media', 'font', 'websocket', 'manifest', 'texttrack', 'eventsource', 'beacon', 'ping', 'other']);
const FORWARD_REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'x-requested-with', 'referer'];
const DROP_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'set-cookie', 'connection', 'keep-alive', 'strict-transport-security', 'alt-svc']);

interface PageState {
  mainHtml: string;
  mainServed: boolean;
}

export interface RenderOptions {
  http: Omit<HttpOptions, 'onRedirect'>;
  userAgent: string;
  waitMs: number;
  timeoutMs: number;
}

/**
 * One browser context per crawl job. Chromium never touches the network itself:
 * every request is intercepted and either served from HTML we already fetched,
 * fetched through the SSRF-guarded client, or aborted.
 */
export class Renderer {
  private pages = new Map<Page, PageState>();

  private constructor(
    private context: BrowserContext,
    private opts: RenderOptions,
  ) {}

  static async create(opts: RenderOptions): Promise<Renderer> {
    const browser = await getBrowser();
    const context = await browser.newContext({
      userAgent: opts.userAgent,
      javaScriptEnabled: true,
      serviceWorkers: 'block',
      acceptDownloads: false,
      viewport: { width: 1280, height: 900 },
      locale: 'en-US',
    });
    const renderer = new Renderer(context, opts);
    await context.route('**/*', (route) => renderer.handle(route));
    // WebSockets bypass normal routing; close them all.
    await context.routeWebSocket(/.*/, (ws) => ws.close()).catch(() => undefined);
    context.on('page', (p) => {
      // Pop-ups opened by page scripts have an opener: close them (their requests are aborted by handle()).
      void p.opener().then((opener) => {
        if (opener) void p.close().catch(() => undefined);
      });
    });
    return renderer;
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    let state: PageState | undefined;
    let isMainFrame = false;
    try {
      const frame = request.frame();
      state = this.pages.get(frame.page());
      isMainFrame = frame === frame.page().mainFrame();
    } catch {
      state = undefined; // service worker or detached frame
    }
    try {
      if (!state || request.method() !== 'GET') return await route.abort('blockedbyclient');
      if (request.isNavigationRequest()) {
        if (isMainFrame && !state.mainServed) {
          state.mainServed = true;
          return await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: state.mainHtml });
        }
        // Script-triggered navigations, form submissions and iframes are not followed.
        return await route.abort('blockedbyclient');
      }
      if (ABORT_TYPES.has(request.resourceType())) return await route.abort('blockedbyclient');
      const url = request.url();
      if (!/^https?:/i.test(url)) return await route.abort('blockedbyclient');
      const reqHeaders = request.headers();
      const headers: Record<string, string> = {};
      for (const h of FORWARD_REQUEST_HEADERS) if (reqHeaders[h]) headers[h] = reqHeaders[h];
      const res = await safeGet(url, {
        ...this.opts.http,
        timeoutMs: Math.min(this.opts.http.timeoutMs, 10_000),
        headers,
      });
      const outHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) {
        if (v === undefined || DROP_RESPONSE_HEADERS.has(k.toLowerCase())) continue;
        outHeaders[k] = Array.isArray(v) ? v.join(', ') : String(v);
      }
      await route.fulfill({ status: res.status, headers: outHeaders, body: res.body });
    } catch {
      await route.abort('failed').catch(() => undefined);
    }
  }

  /** Render already-fetched HTML at `url` and return the DOM after scripts have run. */
  async render(url: string, html: string, signal?: AbortSignal): Promise<string> {
    const page = await this.context.newPage();
    this.pages.set(page, { mainHtml: html, mainServed: false });
    const onAbort = () => void page.close().catch(() => undefined);
    signal?.addEventListener('abort', onAbort, { once: true });
    page.on('dialog', (d) => void d.dismiss().catch(() => undefined));
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: this.opts.timeoutMs });
      if (this.opts.waitMs > 0) {
        await page.waitForLoadState('networkidle', { timeout: this.opts.waitMs }).catch(() => undefined);
      }
      return await page.content();
    } finally {
      signal?.removeEventListener('abort', onAbort);
      this.pages.delete(page);
      await page.close().catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    await this.context.close().catch(() => undefined);
  }
}
