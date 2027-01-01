import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['/', '/projects', '/crawl', '/learning', '/learning/javascript', '/learning/dsa', '/learning/typescript', '/interview', '/system-design', '/system-design/book', '/system-design/book/revision', '/system-design/book/coverage', '/system-design/book/rate-limiter', '/system-design/book/rate-limiter/why-rate-limit', '/system-design/ddia', '/system-design/ddia/revision', '/system-design/ddia/coverage', '/system-design/ddia/storage-engines', '/system-design/ddia/storage-engines/lsm-trees', '/resume', '/about', '/missing'];

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('#root > div')!).backgroundColor);

test.beforeEach(async ({ page }) => {
  // The crawl API runs as a Vercel function; only its limits are needed here.
  await page.route('**/api/crawl', (route) =>
    route.fulfill({
      json: {
        defaults: { maxPages: 25, maxDepth: 3, concurrency: 2 },
        limits: { maxPages: 40, maxDepth: 4, concurrency: 3, timeBudgetSeconds: 240 },
        perIp: { crawls: 5, windowMinutes: 10 },
      },
    }),
  );
});

for (const route of ROUTES) {
  test(`${route} has no console errors, sideways scroll or accessibility violations`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(' | ')}`)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test('theme button changes the colours and the choice survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/');
  const light = await background(page);
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect.poll(() => background(page)).not.toBe(light);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  expect(await background(page)).not.toBe(light);
});

test('every page can be reached from the menu, starting at the top', async ({ page }) => {
  await page.goto('/system-design');
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 2000));
  const menu = page.getByRole('button', { name: 'Open menu' });
  for (const name of ['Projects', 'Crawl', 'Learning', 'Interview', 'Resume', 'About', 'System Design']) {
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
    await expect(page.locator('h1')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  }
});

test('project search updates the URL and links to source', async ({ page }) => {
  await page.goto('/projects');
  await page.getByRole('searchbox').fill('circuit breaker');
  await expect(page).toHaveURL(/q=circuit/);
  await expect(page.getByRole('link', { name: /View code: Circuit Breaker/ }).first()).toHaveAttribute(
    'href',
    'https://github.com/Ameet9/Portfolio/tree/main/learning/system-design/circuit-breaker',
  );
});

test('the resume prints in light colours without the site menu', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', media: 'print' });
  await page.goto('/resume');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('header').first()).toBeHidden();
  expect(await background(page)).toMatch(/255, 255, 255|^oklch\(1 |^white/);
});

test('a book code lab runs under the production security headers', async ({ page }) => {
  await page.goto('/system-design/book/scale-to-millions/cache');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.getByText('requests: 11, database reads: 2')).toBeVisible();
});

test('the two book courses keep separate progress', async ({ page }) => {
  await page.goto('/system-design');
  await page.getByRole('link', { name: /Open the data-intensive course/ }).click();
  await expect(page).toHaveURL(/\/system-design\/ddia$/);
  await page.goto('/system-design/ddia/foundations/describing-performance');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.getByText('p50: 42 ms')).toBeVisible();
  await page.getByRole('button', { name: /complete/i }).first().click();
  expect(await page.evaluate(() => localStorage.getItem('ddia-course-progress'))).toContain('foundations/describing-performance');
  expect(await page.evaluate(() => localStorage.getItem('book-course-progress') ?? '')).not.toContain('foundations/describing-performance');
});
