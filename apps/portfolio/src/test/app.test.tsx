import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import App from '../App';
import AnswerText from '../components/AnswerText';
import ErrorBoundary from '../components/ErrorBoundary';
import { ThemeProvider } from '../contexts/ThemeContext';
import { matchesQuery } from '../lib/search';

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </MemoryRouter>,
  );
}
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name }, { timeout: 5000 });

test.each([
  ['/', 'Senior Engineer Lab', 'Senior Engineer Lab'],
  ['/projects', 'Projects', 'Projects · Senior Engineer Lab'],
  ['/learning', 'Engineering Notebook', 'Engineering Notebook · Senior Engineer Lab'],
  ['/learning/dsa', /Data Structures/, 'Engineering Notebook · Senior Engineer Lab'],
  ['/learning/typescript', /TypeScript/, 'Engineering Notebook · Senior Engineer Lab'],
  ['/interview', 'Interview Preparation', 'Interview Preparation · Senior Engineer Lab'],
  ['/system-design', 'System Design', 'System Design · Senior Engineer Lab'],
  ['/system-design/book', /System Design Interview/, 'System Design Interview Course · Senior Engineer Lab'],
  ['/system-design/ddia', /Data-Intensive Applications/, 'Data-Intensive Applications Course · Senior Engineer Lab'],
  ['/resume', 'Ameet', 'Resume · Senior Engineer Lab'],
  ['/about', /About/, 'About · Senior Engineer Lab'],
  ['/nope', '404', 'Page not found · Senior Engineer Lab'],
  ['/projects/nope', '404', 'Projects · Senior Engineer Lab'],
])('%s renders its heading and title', async (path, h1, title) => {
  open(path);
  expect(await heading(h1)).toBeInTheDocument();
  expect(document.title).toBe(title);
});

test('phone menu opens, navigates and closes', async () => {
  const user = userEvent.setup();
  open('/');
  await heading('Senior Engineer Lab');
  await user.click(screen.getByRole('button', { name: 'Open menu' }));
  const menu = document.getElementById('mobile-menu')!;
  await user.click(within(menu).getByRole('link', { name: 'About' }));
  expect(await heading(/About/)).toBeInTheDocument();
  expect(document.getElementById('mobile-menu')).toBeNull();
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

test('theme button switches and remembers the theme; a system default is not saved', async () => {
  const user = userEvent.setup();
  open('/');
  expect(document.documentElement).toHaveClass('light');
  expect(localStorage.getItem('theme')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
  expect(document.documentElement).toHaveClass('dark');
  expect(localStorage.getItem('theme')).toBe('dark');
});

test('projects can be searched, filtered and paged', async () => {
  const user = userEvent.setup();
  open('/projects');
  await heading('Projects');
  expect(screen.getAllByRole('link', { name: /^View code/ })).toHaveLength(24);
  await user.click(screen.getByRole('button', { name: /Show more/ }));
  expect(screen.getAllByRole('link', { name: /^View code/ })).toHaveLength(48);

  await user.type(screen.getByRole('searchbox'), 'saga');
  await waitFor(() => expect(screen.getAllByRole('link', { name: /^View code/ }).length).toBeLessThan(10));
  await user.clear(screen.getByRole('searchbox'));
  await user.type(screen.getByRole('searchbox'), 'zzzz');
  expect(await screen.findByText(/No projects match/)).toBeInTheDocument();
});

test('interview filters come from the URL and answers expand', async () => {
  const user = userEvent.setup();
  open('/interview?category=Python');
  await heading('Interview Preparation');
  expect(screen.getByRole('button', { name: /^Python \(/ })).toHaveAttribute('aria-pressed', 'true');
  const question = screen.getByRole('button', { name: /exponential backoff/ });
  await user.click(question);
  expect(question).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText(/retry storm/)).toBeVisible();
});

test('AnswerText renders tables, code, lists and nested emphasis as elements', () => {
  const { container } = render(
    <AnswerText text={'| A | B |\n|---|---|\n| `x` | **y** |\n\n1. **Use `z`**\n   ```ts\n   if (a) {\n     b();\n   }\n   ```\n- <img src=x onerror=alert(1)>'} />,
  );
  expect(screen.getAllByRole('columnheader')).toHaveLength(2);
  expect(container.querySelector('pre')).toHaveTextContent('if (a) { b(); }');
  expect(container.querySelector('pre')!.textContent).toBe('if (a) {\n  b();\n}');
  expect(container.querySelector('strong code')).toHaveTextContent('z');
  expect(container.querySelector('img')).toBeNull();
  expect(container).toHaveTextContent('1.');
});

test('a crashed page shows a message without leaking the error text', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Boom = () => {
    throw new Error('secret detail');
  };
  render(
    <ErrorBoundary>
      <Boom />
    </ErrorBoundary>,
  );
  expect(screen.getByRole('button', { name: 'Reload Page' })).toBeInTheDocument();
  expect(screen.queryByText(/secret detail/)).toBeNull();
});

test('matchesQuery needs every word, in any order', () => {
  expect(matchesQuery('redis lock', ['Distributed Locking', 'Redis'])).toBe(true);
  expect(matchesQuery('redis kafka', ['Redis'])).toBe(false);
  expect(matchesQuery('  ', ['anything'])).toBe(true);
});
