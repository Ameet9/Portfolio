export type Status = 'todo' | 'in-progress' | 'done';
export type StatusFilter = Status | 'all';

export interface Task {
  readonly id: number;
  readonly title: string;
  readonly status: Status;
}

export const STATUSES: readonly Status[] = ['todo', 'in-progress', 'done'];

/** Deterministic fake data (seeded LCG) so tests and demos see the same board every time. */
export function generateTasks(count: number, seed = 42): Task[] {
  if (!Number.isInteger(count) || count < 0 || count > 100_000) {
    throw new RangeError('count must be an integer between 0 and 100000');
  }
  let s = seed >>> 0;
  const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: `Task ${i + 1}: ${VERBS[Math.floor(next() * VERBS.length)]} ${NOUNS[Math.floor(next() * NOUNS.length)]}`,
    status: STATUSES[Math.floor(next() * STATUSES.length)] as Status,
  }));
}

export function filterTasks(tasks: readonly Task[], filter: StatusFilter): readonly Task[] {
  return filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);
}

const VERBS = ['Draft', 'Review', 'Refactor', 'Deploy', 'Test', 'Document', 'Triage', 'Estimate'];
const NOUNS = ['login flow', 'billing job', 'search index', 'cache layer', 'release notes', 'dashboard', 'API schema', 'alerts'];
