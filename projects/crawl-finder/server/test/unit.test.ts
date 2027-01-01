import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { normalizeUrl, isSameSite, skipReason, parseStartUrl } from '../src/crawler/urlPolicy.js';
import { assertAllowedAddress, assertAllowedUrl, BlockedError } from '../src/crawler/ssrf.js';
import { resolveQuery, extractMatches } from '../src/crawler/extract.js';
import { extractLinks } from '../src/crawler/links.js';
import { parseHtml, TooDeepError } from '../src/crawler/parseHtml.js';
import { csvField } from '../src/export.js';

const n = (u: string, ignoreQuery = false) => normalizeUrl(u, { ignoreQuery });

test('normalizeUrl collapses duplicate forms', () => {
  assert.equal(n('HTTPS://Example.com:443/About/'), 'https://example.com/About');
  assert.equal(n('https://example.com/about#team'), 'https://example.com/about');
  assert.equal(n('https://example.com/about?utm_source=x&gclid=1'), 'https://example.com/about');
  assert.equal(n('https://example.com/index.html'), 'https://example.com/');
  assert.equal(n('https://example.com/a?b=2&a=1'), 'https://example.com/a?a=1&b=2');
  assert.equal(n('https://example.com/a?b=2&a=1', true), 'https://example.com/a');
  assert.equal(n('https://example.com//x//y/'), 'https://example.com/x/y');
  assert.equal(n('https://example.com/%61bout'), 'https://example.com/about');
  assert.equal(n('http://example.com:80/'), 'http://example.com/');
  assert.equal(n('mailto:a@b.c'), null);
});

test('isSameSite: same host, www-equivalent, no externals', () => {
  const start = new URL('https://example.com');
  assert.ok(isSameSite(new URL('https://example.com/about'), start, false));
  assert.ok(isSameSite(new URL('https://www.example.com/blog'), start, false));
  assert.ok(isSameSite(new URL('http://example.com/x'), start, false));
  assert.ok(!isSameSite(new URL('https://google.com'), start, false));
  assert.ok(!isSameSite(new URL('https://facebook.com/example.com'), start, false));
  assert.ok(!isSameSite(new URL('https://example.com.evil.com/'), start, false));
  assert.ok(!isSameSite(new URL('https://shop.example.com/'), start, false));
  assert.ok(isSameSite(new URL('https://shop.example.com/'), start, true));
  assert.ok(!isSameSite(new URL('https://notexample.com/'), start, true));
  assert.ok(!isSameSite(new URL('http://example.com:8080/'), start, false));
});

test('skipReason blocks state-changing, non-HTML and trap URLs', () => {
  const s = (u: string) => skipReason(new URL(u));
  assert.equal(s('https://e.com/about'), null);
  assert.equal(s('https://e.com/blog/how-to-login-faster'), null);
  assert.equal(s('https://e.com/logout'), 'state-changing or login route');
  assert.equal(s('https://e.com/account/settings'), 'state-changing or login route');
  assert.equal(s('https://e.com/cart'), 'state-changing or login route');
  assert.equal(s('https://e.com/wp-login.php'), 'state-changing or login route');
  assert.equal(s('https://e.com/shop?add-to-cart=5'), 'state-changing or login route');
  assert.equal(s('https://e.com/item?action=delete'), 'state-changing or login route');
  assert.equal(s('https://e.com/file.pdf'), 'non-html file');
  assert.equal(s('https://e.com/photo.JPG'), 'non-html file');
  assert.equal(s('https://e.com/page.html'), null);
  assert.equal(s('https://e.com/a/b/a/b/a/b'), 'possible crawl trap');
});

test('parseStartUrl adds https and rejects other schemes', () => {
  assert.equal(parseStartUrl('example.com').toString(), 'https://example.com/');
  assert.throws(() => parseStartUrl('ftp://example.com'));
  assert.throws(() => parseStartUrl('   '));
});

test('SSRF guard blocks private, loopback and metadata targets', () => {
  const strict = { allowPrivate: false };
  const local = { allowPrivate: true };
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.5.4', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '100.64.0.1', '64:ff9b::7f00:1', '224.0.0.1']) {
    assert.throws(() => assertAllowedAddress(ip, strict), BlockedError, ip);
  }
  assert.doesNotThrow(() => assertAllowedAddress('93.184.215.14', strict));
  assert.doesNotThrow(() => assertAllowedAddress('2606:2800:21f:cb07:6820:80da:af6b:8b2c', strict));
  // opt-in flag allows local networks but never metadata/link-local
  assert.doesNotThrow(() => assertAllowedAddress('127.0.0.1', local));
  assert.throws(() => assertAllowedAddress('169.254.169.254', local), BlockedError);
  assert.throws(() => assertAllowedAddress('fe80::1', local), BlockedError);

  assert.throws(() => assertAllowedUrl('http://localhost:3000', strict), BlockedError);
  assert.throws(() => assertAllowedUrl('http://metadata.google.internal/', strict), BlockedError);
  assert.throws(() => assertAllowedUrl('http://2130706433/', strict), BlockedError); // 127.0.0.1 in decimal
  assert.throws(() => assertAllowedUrl('http://0x7f.1/', strict), BlockedError);
  assert.throws(() => assertAllowedUrl('http://[::1]/', strict), BlockedError);
  assert.throws(() => assertAllowedUrl('file:///etc/passwd', strict), BlockedError);
  assert.throws(() => assertAllowedUrl('https://user:pw@example.com', strict), BlockedError);
  assert.doesNotThrow(() => assertAllowedUrl('https://example.com/', strict));
  assert.doesNotThrow(() => assertAllowedUrl('http://localhost:5055', local));
});

test('resolveQuery auto-detects modes', () => {
  assert.equal(resolveQuery('img', 'auto').mode, 'tag');
  assert.equal(resolveQuery('<img>', 'auto').query, 'img');
  assert.deepEqual([resolveQuery('image', 'auto').mode, resolveQuery('image', 'auto').query], ['tag', 'img']);
  assert.equal(resolveQuery('h1', 'auto').mode, 'tag');
  assert.equal(resolveQuery('meta', 'auto').mode, 'meta');
  assert.equal(resolveQuery('.product-card', 'auto').mode, 'selector');
  assert.equal(resolveQuery('div.card > a', 'auto').mode, 'selector');
  assert.equal(resolveQuery('a[href$=".pdf"]', 'auto').mode, 'selector');
  assert.equal(resolveQuery('pricing', 'auto').mode, 'text');
  assert.equal(resolveQuery('contact us', 'auto').mode, 'text');
  assert.equal(resolveQuery('image', 'text').mode, 'text');
  assert.throws(() => resolveQuery('div[', 'selector'));
  assert.throws(() => resolveQuery('', 'auto'));
});

const PAGE = `<!doctype html><html lang="en"><head><title>Test Page</title>
<meta name="description" content="Desc"><meta property="og:title" content="OG"><link rel="canonical" href="/canon">
<base href="https://site.test/sub/"></head><body>
<p>Our <b>Pricing</b> is fair. Pricing again.</p><script>var pricing = 1;</script>
<div class="card" id="c1"><h2>Card</h2><img data-src="lazy.jpg" src="data:image/gif;base64,R0lGOD" alt="L"></div>
<img><img src="/abs.png" width="10" height="20" title="T">
<a href="page2">Next</a><a href="https://other.test/">Out</a><a href="mailto:x@y">Mail</a><a href="#frag">Frag</a>
</body></html>`;

test('extract: tags, lazy images and broken images', () => {
  const $ = cheerio.load(PAGE);
  const imgs = extractMatches($, 'https://site.test/sub/index', resolveQuery('img', 'auto'), 100);
  assert.equal(imgs.length, 3);
  assert.equal(imgs[0].details.previewUrl, 'https://site.test/sub/lazy.jpg');
  assert.equal((imgs[0].details.parent as { id: string }).id, 'c1');
  assert.equal(imgs[1].details.broken, true);
  assert.equal(imgs[1].details.missingAlt, true);
  assert.equal(imgs[2].details.src, 'https://site.test/abs.png');
  assert.equal(imgs[2].details.width, '10');
});

test('extract: text search ignores scripts and gives context', () => {
  const $ = cheerio.load(PAGE);
  const r = extractMatches($, 'https://site.test/', resolveQuery('pricing', 'auto'), 100);
  assert.equal(r.length, 2);
  assert.equal(r[0].details.matchedText, 'Pricing');
  assert.match(String(r[0].details.context), /Our Pricing is fair/);
  assert.equal(r[0].details.element, 'p');
});

test('extract: selector and metadata', () => {
  const $ = cheerio.load(PAGE);
  const cards = extractMatches($, 'https://site.test/', resolveQuery('.card', 'auto'), 100);
  assert.equal(cards.length, 1);
  assert.match(cards[0].html!, /class="card"/);
  const meta = extractMatches($, 'https://site.test/sub/x', resolveQuery('meta', 'auto'), 100);
  assert.equal(meta.length, 1);
  assert.equal(meta[0].details.description, 'Desc');
  assert.equal(meta[0].details.canonical, 'https://site.test/canon');
  assert.deepEqual(meta[0].details.openGraph, { 'og:title': 'OG' });
});

test('extractLinks honours <base> and ignores non-http links', () => {
  const $ = cheerio.load(PAGE);
  const links = extractLinks($, 'https://site.test/sub/index').map(String);
  assert.deepEqual(links, ['https://site.test/sub/page2', 'https://other.test/']);
});

test('csvField quotes and neutralises formulas', () => {
  assert.equal(csvField('a,b'), '"a,b"');
  assert.equal(csvField('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvField(null), '');
});

test('parseHtml refuses hostile nesting quickly and still parses normal pages', () => {
  const t0 = Date.now();
  for (const open of ['<div>', '<b>', '<svg><foreignObject><x-y/>', '<table><tr><td>']) {
    assert.throws(() => parseHtml(open.repeat(100_000)), TooDeepError, open);
  }
  assert.ok(Date.now() - t0 < 2000, 'must stop early instead of parsing the whole tree');
  assert.equal(parseHtml(`${'<div>'.repeat(300)}<a href="/x">deep</a>`)('a').text(), 'deep');
  assert.equal(parseHtml('<p>one<p>two').root().find('p').length, 2);
});
