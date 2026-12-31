type Shape = 'box' | 'pill' | 'cylinder' | 'stack' | 'queue' | 'hex' | 'cloud';

export interface NodeStyle {
  shape: Shape;
  /** Tailwind fill and stroke, for light and dark. */
  box: string;
  name: string;
  info: string;
}

const blue = 'fill-blue-50 stroke-blue-500 dark:fill-blue-950 dark:stroke-blue-400';
const green = 'fill-emerald-50 stroke-emerald-600 dark:fill-emerald-950 dark:stroke-emerald-400';
const amber = 'fill-amber-50 stroke-amber-500 dark:fill-amber-950 dark:stroke-amber-400';
const purple = 'fill-purple-50 stroke-purple-500 dark:fill-purple-950 dark:stroke-purple-400';
const cyan = 'fill-cyan-50 stroke-cyan-600 dark:fill-cyan-950 dark:stroke-cyan-400';
const red = 'fill-red-50 stroke-red-500 dark:fill-red-950 dark:stroke-red-400';
const gray = 'fill-gray-50 stroke-gray-400 dark:fill-gray-800 dark:stroke-gray-500';

export const nodeStyles: Record<string, NodeStyle> = {
  user: {
    shape: 'pill',
    box: purple,
    name: 'Client',
    info: 'A person or device that uses the system.',
  },
  dns: {
    shape: 'cloud',
    box: gray,
    name: 'DNS',
    info: 'Translates a domain name into an IP address.',
  },
  cdn: {
    shape: 'cloud',
    box: cyan,
    name: 'CDN',
    info: 'Servers near the user that deliver cached static content.',
  },
  lb: {
    shape: 'hex',
    box: amber,
    name: 'Load balancer',
    info: 'Spreads incoming traffic over several servers and skips unhealthy ones.',
  },
  server: {
    shape: 'box',
    box: green,
    name: 'Servers',
    info: 'Runs application code and answers requests.',
  },
  svc: {
    shape: 'box',
    box: blue,
    name: 'Service',
    info: 'A component with one clear job in this design.',
  },
  worker: {
    shape: 'box',
    box: green,
    name: 'Workers',
    info: 'Processes jobs in the background, outside the user’s request.',
  },
  queue: {
    shape: 'queue',
    box: amber,
    name: 'Queue',
    info: 'Holds messages until a consumer is ready, so both sides can work at their own speed.',
  },
  cache: {
    shape: 'stack',
    box: cyan,
    name: 'Cache',
    info: 'Keeps frequently used data in memory for fast reads.',
  },
  db: { shape: 'cylinder', box: blue, name: 'Database', info: 'Stores data permanently.' },
  store: {
    shape: 'cylinder',
    box: purple,
    name: 'Storage',
    info: 'Stores files or large objects.',
  },
  decision: {
    shape: 'hex',
    box: purple,
    name: 'Decision',
    info: 'Checks a condition and chooses the next path.',
  },
  start: { shape: 'pill', box: gray, name: 'Start or end', info: 'Where the flow begins or ends.' },
  plain: {
    shape: 'box',
    box: gray,
    name: 'Item',
    info: 'A piece of data or an intermediate result.',
  },
  good: { shape: 'box', box: green, name: 'Result', info: 'The desired or healthy result.' },
  bad: {
    shape: 'box',
    box: red,
    name: 'Problem',
    info: 'The part that fails, changes or needs attention.',
  },
};
