/**
 * Local multi-level sample website for testing Crawl Finder, plus a decoy
 * "external" site on a different host (127.0.0.1) that counts every hit.
 *
 *   npm run sample-site            → http://localhost:5055 (external decoy on 127.0.0.1:5056)
 *
 * Crawl it with ALLOW_PRIVATE_TARGETS=true in .env.
 */
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export interface SampleSites {
  url: string;
  externalUrl: string;
  hits: Map<string, number>;
  externalHits: Map<string, number>;
  close(): Promise<void>;
}

function layout(title: string, body: string, head = ''): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
</head>
<body>
<nav class="main-nav"><a href="/">Home</a> <a href="/about">About</a> <a href="/products">Products</a> <a href="/blog">Blog</a></nav>
<main>
${body}
</main>
<footer><p>&copy; Acme Corp</p></footer>
</body>
</html>`;
}

export function startSampleSites(port = 5055, externalPort = 5056): Promise<SampleSites> {
  const hits = new Map<string, number>();
  const externalHits = new Map<string, number>();
  const EXT = `http://127.0.0.1:${externalPort}`;
  let flakyCount = 0;

  const pages: Record<string, () => string> = {
    '/': () =>
      layout(
        'Acme Home',
        `<h1>Welcome to Acme</h1>
<p>Acme builds tools. See our <a href="/pricing">pricing</a> or read the <a href="/blog">blog</a>.</p>
<img id="hero" src="/img/hero.jpg" alt="Acme hero banner" title="Hero" width="1200" height="400">
<img class="lazy" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-src="/img/lazy-photo.jpg" alt="Lazy loaded photo">
<img src="/img/no-alt.png">
<img alt="Image with no source">
<picture><source srcset="/img/pic-large.webp 2x"><img src="/img/pic.jpg" alt="Picture element"></picture>
<ul class="links">
  <li><a href="/about">About us</a></li>
  <li><a href="/about/">About (trailing slash duplicate)</a></li>
  <li><a href="/about?utm_source=newsletter&utm_medium=email">About (tracking duplicate)</a></li>
  <li><a href="/about#team">About (fragment duplicate)</a></li>
  <li><a href="/index.html">Home (index.html duplicate)</a></li>
  <li><a href="#top">Top</a></li>
  <li><a href="/products">Products</a></li>
  <li><a href="/tracking?b=2&a=1">Query order A</a> <a href="/tracking?a=1&b=2">Query order B</a></li>
  <li><a href="/broken">Broken links page</a></li>
  <li><a href="/flaky">Flaky page</a></li>
  <li><a href="/redirect-me">Internal redirect</a></li>
  <li><a href="/redirect-external">External redirect</a></li>
  <li><a href="/private/secret">Private (robots.txt disallowed)</a></li>
  <li><a href="/logout">Log out</a> <a href="/cart">Cart</a> <a href="/login">Log in</a> <a href="/products?add-to-cart=12">Add to cart</a></li>
  <li><a href="/files/brochure.pdf">Brochure PDF</a></li>
  <li><a href="mailto:hello@acme.test">Email</a> <a href="tel:+100000">Call</a> <a href="javascript:void(0)">JS link</a></li>
  <li><a href="${EXT}/ext-page">Partner site</a> <a href="https://facebook.com/acme">Facebook</a> <a href="https://google.com">Google</a></li>
</ul>`,
        `<meta name="description" content="Acme home page description">
<meta property="og:title" content="Acme — Home">
<meta property="og:image" content="/img/og.png">
<meta name="twitter:card" content="summary">
<meta name="robots" content="index,follow">
<link rel="canonical" href="/">`,
      ),
    '/about': () =>
      layout('About Acme', `<h1>About</h1><p>We are a small team.</p><a href="/about/team">Team</a> <a href="/about/company">Company</a>`, '<meta name="description" content="About Acme">'),
    '/about/team': () =>
      layout('Our Team', `<h1>Team</h1><div class="team"><img src="/img/alice.jpg" alt="Alice"><img src="/img/bob.jpg" alt="Bob" loading="lazy"></div><a href="/">Back home</a>`),
    '/about/company': () => layout('Company', `<h1>Company</h1><p>Founded in 2020.</p><a href="/about">Back to about</a>`),
    '/products': () =>
      layout(
        'Products',
        `<h1>Products</h1>
<div class="product-card" data-sku="P1"><img src="/img/p1.jpg" alt="Product one"><h2>Product One</h2><span class="price">$10</span></div>
<div class="product-card" data-sku="P2"><img src="/img/p2.jpg" alt="Product two"><h2>Product Two</h2><span class="price">$20</span></div>
<a href="/products/category1">Category 1</a> <a href="/products/category2">Category 2</a>`,
      ),
    '/products/category1': () =>
      layout(
        'Category 1',
        `<h1>Category 1</h1>
<div class="product-card" data-sku="C1-A"><h2>Alpha</h2></div>
<div class="product-card" data-sku="C1-B"><h2>Beta</h2></div>
<div class="product-card" data-sku="C1-C"><h2>Gamma</h2></div>
<a href="/products/category1/item-1">Item 1</a>`,
      ),
    '/products/category1/item-1': () =>
      layout('Item 1', `<h1>Item 1</h1><p>Item pricing starts at <strong>$5</strong> per month.</p><a href="/products">All products</a>`),
    '/products/category2': () => layout('Category 2', `<h1>Category 2</h1><div class="product-card" data-sku="C2-A"><h2>Delta</h2></div>`),
    '/blog': () => layout('Blog', `<h1>Blog</h1><a href="/blog/post1">Post 1</a> <a href="/blog/post2">Post 2</a>`),
    '/blog/post1': () => layout('Post 1', `<h1>Post 1</h1><p>Hello world.</p>`),
    '/blog/post2': () => layout('Post 2', `<h1>Post 2</h1><p>See <a href="/blog/post1">post 1</a> and our <a href="/spa">interactive app</a>.</p>`),
    '/spa': () =>
      layout(
        'SPA Page',
        `<div id="app">Loading…</div>
<script src="/static/spa.js"></script>`,
      ),
    '/spa/hidden-page': () => layout('Hidden JS Page', `<h1>Hidden page</h1><p>Only reachable through JavaScript-rendered links.</p>`),
    '/spa/from-api': () => layout('From API', `<h1>From API</h1><p>Linked from data loaded with fetch().</p>`),
    '/pricing': () =>
      layout(
        'Pricing',
        `<h1>Pricing</h1><section class="pricing"><p>Our Pricing is simple.</p><p>Compare <em>pricing</em> tiers below.</p></section>`,
        '<meta name="description" content="Acme pricing plans">',
      ),
    '/broken': () => layout('Broken links', `<a href="/missing">Missing page</a> <a href="/error500">Server error</a>`),
    '/tracking': () => layout('Tracking', `<p>Query parameters page.</p>`),
    '/private/secret': () => layout('Secret', `<p>You should never see this.</p>`),
    '/logout': () => layout('Logged out', `<p>Bye.</p>`),
    '/cart': () => layout('Cart', `<p>Cart.</p>`),
    '/login': () => layout('Login', `<form method="post"><input name="u"></form>`),
  };

  const spaJs = `
(function () {
  setTimeout(function () {
    var app = document.getElementById('app');
    app.innerHTML = '<h1>Dynamic pricing</h1>' +
      '<div class="product-card" data-sku="JS-1"><h2>JS Product</h2></div>' +
      '<img src="/img/js-image.jpg" alt="Rendered by JavaScript">' +
      '<a href="/spa/hidden-page">Hidden page</a> ' +
      '<a href="${EXT}/js-external">JS external link</a>';
    fetch('/api/data.json').then(function (r) { return r.json(); }).then(function (d) {
      var a = document.createElement('a'); a.href = d.link; a.textContent = 'From API';
      app.appendChild(a);
    });
    // A script trying to change state must be blocked by the crawler.
    fetch('/api/track', { method: 'POST', body: 'x' }).catch(function () {});
  }, 100);
})();`;

  const site = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    const p = url.pathname;
    const key = req.method === 'GET' ? p : `${req.method} ${p}`;
    hits.set(key, (hits.get(key) ?? 0) + 1);
    const html = (status: number, body: string) => {
      res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(body);
    };
    if (p === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('User-agent: *\nDisallow: /private/\n');
    }
    if (p === '/static/spa.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      return res.end(spaJs);
    }
    if (p === '/api/data.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ link: '/spa/from-api' }));
    }
    if (p === '/redirect-me') {
      res.writeHead(301, { Location: '/about/company' });
      return res.end();
    }
    if (p === '/redirect-external') {
      res.writeHead(302, { Location: `${EXT}/redirected` });
      return res.end();
    }
    if (p === '/flaky') {
      flakyCount++;
      if (flakyCount === 1) return html(503, 'Try again');
      return html(200, layout('Flaky page', '<p>Worked on retry.</p>'));
    }
    if (p === '/error500') return html(500, 'Internal error');
    if (p.startsWith('/img/')) {
      // Every sample image is a generated SVG placeholder, except one deliberately broken URL.
      if (p === '/img/no-alt.png') {
        res.writeHead(404);
        return res.end();
      }
      const name = p.slice(5).replace(/\.\w+$/, '');
      let h = 0;
      for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,62%)"/><stop offset="1" stop-color="hsl(${(h + 50) % 360},70%,48%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><text x="200" y="160" font-family="sans-serif" font-size="28" fill="white" text-anchor="middle">${name}</text></svg>`,
      );
    }
    if (p.endsWith('.pdf')) {
      res.writeHead(404);
      return res.end();
    }
    const normalized = p === '/index.html' ? '/' : p.length > 1 ? p.replace(/\/$/, '') : p;
    const page = pages[normalized];
    if (!page) return html(404, layout('Not found', '<h1>404</h1>'));
    return html(200, page());
  });

  const external = http.createServer((req, res) => {
    const p = new URL(req.url ?? '/', 'http://x').pathname;
    externalHits.set(p, (externalHits.get(p) ?? 0) + 1);
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><head><title>External</title></head><body><a href="/deeper">deeper</a></body></html>');
  });

  return new Promise((resolve, reject) => {
    site.once('error', reject);
    external.once('error', reject);
    site.listen(port, () => {
      external.listen(externalPort, '127.0.0.1', () => {
        const actualPort = (site.address() as { port: number }).port;
        resolve({
          url: `http://localhost:${actualPort}`,
          externalUrl: EXT,
          hits,
          externalHits,
          close: () =>
            new Promise<void>((r) => {
              site.closeAllConnections();
              external.closeAllConnections();
              site.close(() => external.close(() => r()));
            }),
        });
      });
    });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const sites = await startSampleSites();
  console.log(`Sample site:   ${sites.url}`);
  console.log(`External decoy: ${sites.externalUrl} (must never receive hits)`);
  setInterval(() => {
    if (sites.externalHits.size) console.warn('⚠ External decoy was hit:', Object.fromEntries(sites.externalHits));
  }, 5000).unref();
}
