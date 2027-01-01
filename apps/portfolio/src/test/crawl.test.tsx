import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import CrawlRunner from '../components/crawl/CrawlRunner';
import { csvField, resultsToCsv } from '../components/crawl/exportResults';

const limits = {
  defaults: { maxPages: 25, maxDepth: 3, concurrency: 2 },
  limits: { maxPages: 40, maxDepth: 4, concurrency: 3, timeBudgetSeconds: 240 },
  perIp: { crawls: 5, windowMinutes: 10 },
};
const match = { id: 'a', seq: 1, pageUrl: 'https://e.com/p', pageTitle: 'P', depth: 0, kind: 'element', match: 'Hello', details: { tag: 'h1' }, html: '<h1>Hello</h1>' };
const stats = { discovered: 1, queued: 0, inProgress: 0, crawled: 1, failed: 0, skipped: 0, matches: 1, pagesWithMatches: 1, externalLinksIgnored: 0, durationMs: 10, resultsTruncated: false };

/** A response whose lines are split at awkward places, as a real network would. */
function ndjson(lines: object[]) {
  const text = lines.map((l) => JSON.stringify(l) + '\n').join('');
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 37) c.enqueue(bytes.slice(i, i + 37));
        c.close();
      },
    }),
  );
}

function mockApi(post: () => Response | Promise<Response>) {
  const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? Promise.resolve().then(post) : Promise.resolve(Response.json(limits)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function crawl() {
  const user = userEvent.setup();
  render(<CrawlRunner />);
  await screen.findByText(/up to 40 pages/);
  await user.type(screen.getByLabelText('Website URL'), 'e.com');
  await user.click(screen.getByRole('button', { name: 'Start crawl' }));
  return user;
}

test('streams results, and a result opens from the keyboard', async () => {
  const fetchMock = mockApi(() =>
    ndjson([
      { type: 'start', data: { mode: 'tag', query: 'h1', explanation: 'All <h1> elements.', startUrl: 'https://e.com/' } },
      { type: 'results', data: [match] },
      { type: 'done', data: { job: { status: 'completed', warnings: [] }, stats } },
    ]),
  );
  const user = await crawl();
  const row = await screen.findByRole('button', { name: 'Hello' });
  expect(screen.getByText('completed')).toBeInTheDocument();
  row.focus();
  await user.keyboard('{Enter}');
  expect(row).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('<h1>Hello</h1>')).toBeInTheDocument();
  expect(JSON.parse(fetchMock.mock.calls.at(-1)![1]!.body as string)).toMatchObject({ url: 'e.com', query: 'img', options: { maxPages: 25 } });
});

test('shows the server message when a crawl is refused', async () => {
  mockApi(() => Response.json({ error: 'You have started 5 crawls recently.' }, { status: 429 }));
  await crawl();
  expect(await screen.findByRole('alert')).toHaveTextContent('5 crawls recently');
});

test('reports a network failure and a cut connection', async () => {
  mockApi(() => Promise.reject(new TypeError('offline')));
  const user = await crawl();
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the crawler');
  mockApi(() => ndjson([{ type: 'start', data: { mode: 'tag', query: 'h1', explanation: 'x', startUrl: 'https://e.com/' } }]));
  await user.click(screen.getByRole('button', { name: 'Start crawl' }));
  expect(await screen.findByText(/connection ended before/)).toBeInTheDocument();
});

test('CSV export quotes fields and neutralises formulas', () => {
  expect(csvField('=1+1')).toBe("'=1+1");
  expect(csvField('a "b", c')).toBe('"a ""b"", c"');
  const csv = resultsToCsv([{ ...match, kind: 'element' }]);
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv.split('\r\n')).toHaveLength(3);
});
