import type { CodeLab } from '../book/types';

/** Code labs by lesson key. All of them are additions by this course. */
export const labs: Record<string, CodeLab> = {
  'foundations/describing-performance': {
    title: 'Average and percentiles',
    task: 'Add a few very slow requests and watch which numbers move.',
    code: `const times = [31, 35, 38, 40, 42, 45, 48, 52, 60, 2400]; // ms

const sorted = [...times].sort((a, b) => a - b);
const p = (q) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
const mean = times.reduce((a, b) => a + b) / times.length;

console.log('mean:', Math.round(mean), 'ms');
console.log('p50: ', p(0.5), 'ms');
console.log('p90: ', p(0.9), 'ms');
console.log('p99: ', p(0.99), 'ms');`,
  },
  'storage-engines/hash-indexes': {
    title: 'A log with a hash index',
    task: 'Write "a" a few more times and see how much space compaction saves.',
    code: `let log = '';
const index = new Map(); // key -> position in the log

function set(key, value) {
  index.set(key, log.length);
  log += key + ',' + value + '\\n';
}
function get(key) {
  if (!index.has(key)) return undefined;
  const start = index.get(key);
  return log.slice(start, log.indexOf('\\n', start)).split(',')[1];
}
function compact() {
  const latest = [...index.keys()].map((key) => [key, get(key)]);
  log = '';
  latest.forEach(([key, value]) => set(key, value));
}

set('a', 'one'); set('b', 'two'); set('a', 'three');
console.log('a =', get('a'), '| log size', log.length);
compact();
console.log('a =', get('a'), '| after compaction', log.length);`,
  },
  'encoding/thrift-protobuf': {
    title: 'Numbers of variable length',
    task: 'Try 127, 128 and 300. When does a number need one more byte?',
    code: `function varint(n) {
  const bytes = [];
  while (n > 127) {
    bytes.push((n % 128) + 128); // highest bit: more bytes follow
    n = Math.floor(n / 128);
  }
  bytes.push(n);
  return bytes;
}
function decode(bytes) {
  return bytes.reduce((sum, b, i) => sum + (b % 128) * 128 ** i, 0);
}

for (const n of [5, 127, 128, 1337, 1000000]) {
  const bytes = varint(n);
  const bits = bytes.map((b) => b.toString(2).padStart(8, '0')).join(' ');
  console.log(n, '->', bits, '->', decode(bytes));
}`,
  },
  'replication/leaderless': {
    title: 'Quorum reads and writes',
    task: 'Set W to 1 and R to 1, run it a few times, and look for old values.',
    code: `const N = 3, W = 2, R = 2;
const nodes = Array.from({ length: N }, () => ({ version: 0, value: 'old' }));
const pick = (count) => [...nodes].sort(() => Math.random() - 0.5).slice(0, count);

let stale = 0;
for (let version = 1; version <= 1000; version++) {
  for (const node of pick(W)) Object.assign(node, { version, value: 'v' + version });
  const newest = pick(R).reduce((a, b) => (a.version > b.version ? a : b));
  if (newest.version !== version) stale++;
}

console.log('W + R > N:', W + R > N);
console.log('old values read:', stale, 'of 1000');`,
  },
  'replication/concurrent-writes': {
    title: 'Compare version vectors',
    task: 'Change the vectors so that the second pair is no longer concurrent.',
    code: `function compare(a, b) {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const aAhead = keys.some((k) => (a[k] || 0) > (b[k] || 0));
  const bAhead = keys.some((k) => (b[k] || 0) > (a[k] || 0));
  if (aAhead && bAhead) return 'concurrent: keep both and merge';
  if (aAhead) return 'first is newer';
  if (bAhead) return 'second is newer';
  return 'equal';
}

console.log(compare({ A: 2, B: 1 }, { A: 1, B: 1 }));
console.log(compare({ A: 2, B: 1 }, { A: 1, B: 2 }));`,
  },
  'partitioning/hash-partitioning': {
    title: 'Key ranges or hash?',
    task: 'All keys start with today’s date. Compare both ways, then try to find all keys of one hour.',
    code: `const keys = Array.from({ length: 1000 }, (_, i) =>
  '2026-05-14T' + String(i % 24).padStart(2, '0') + ':' + i);

function hash(text) {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h ^ (h >>> 15)) >>> 0;
}
const count = (partitionOf) => {
  const sizes = [0, 0, 0, 0];
  keys.forEach((key) => sizes[partitionOf(key)]++);
  return sizes;
};

// One partition per quarter of the year
console.log('by range:', count((k) => Math.floor((Number(k.slice(5, 7)) - 1) / 3)));
console.log('by hash: ', count((k) => hash(k) % 4));`,
  },
  'transactions/snapshot-isolation': {
    title: 'Which version can I see?',
    task: 'Let transaction 12 read as well. What does it see?',
    code: `// Each version knows who created and who deleted it
const versions = [
  { value: 500, createdBy: 3, deletedBy: 13 },
  { value: 400, createdBy: 13, deletedBy: null },
];
const committed = new Set([3, 13]);

function visible(version, me) {
  const before = (tx) =>
    tx === me.id || (tx < me.id && committed.has(tx) && !me.runningAtStart.includes(tx));
  return before(version.createdBy) && !(version.deletedBy && before(version.deletedBy));
}
const read = (me) => versions.find((v) => visible(v, me)).value;

console.log('tx 14, while 13 was running:', read({ id: 14, runningAtStart: [13] }));
console.log('tx 15, after 13 finished:   ', read({ id: 15, runningAtStart: [] }));`,
  },
  'distributed-trouble/majority-truth': {
    title: 'Fencing tokens',
    task: 'Set CHECK to false and see what the sleeping client destroys.',
    code: `const CHECK = true;
let lastToken = 0;
const storage = { highest: 0, file: '' };

const getLock = () => ++lastToken;
function write(client, token, text) {
  if (CHECK && token < storage.highest) {
    console.log(client, 'refused, token', token, 'is too old');
    return;
  }
  storage.highest = token;
  storage.file = text;
  console.log(client, 'wrote with token', token);
}

const a = getLock();                 // client A gets the lock, then sleeps
const b = getLock();                 // the lock expires, B gets it
write('B', b, 'new data from B');
write('A', a, 'old data from A');    // A wakes up and notices nothing
console.log('file:', storage.file);`,
  },
  'consistency-consensus/sequence-numbers': {
    title: 'Lamport timestamps',
    task: 'Remove the message from A to B. Is the order still the same?',
    code: `class Node {
  constructor(name) { this.name = name; this.counter = 0; }
  event(label) { return { label, time: ++this.counter, node: this.name }; }
  receive(message) { this.counter = Math.max(this.counter, message.time); }
}

const A = new Node('A'), B = new Node('B');
const events = [A.event('a1'), A.event('a2'), B.event('b1')];
B.receive(events[1]);                // B has seen a2
events.push(B.event('b2'));
events.push(A.event('a3'));

events.sort((x, y) => x.time - y.time || x.node.localeCompare(y.node));
console.log(events.map((e) => e.label + ' (' + e.time + ',' + e.node + ')').join('  '));`,
  },
  'batch/mapreduce': {
    title: 'A tiny MapReduce',
    task: 'Count words by their first letter. You only need to change the mapper.',
    code: `const lines = ['the boar eats the roots', 'the river runs', 'a boar runs'];

const mapper = (line) => line.split(' ').map((word) => [word, 1]);
const reducer = (key, values) => [key, values.reduce((a, b) => a + b)];

function run(input) {
  const pairs = input.flatMap(mapper);
  const groups = new Map();
  for (const [key, value] of pairs.sort(([a], [b]) => (a < b ? -1 : 1))) {
    groups.set(key, [...(groups.get(key) || []), value]);
  }
  return [...groups].map(([key, values]) => reducer(key, values));
}

run(lines).forEach(([word, count]) => console.log(word, count));`,
  },
  'batch/reduce-side-joins': {
    title: 'Sort-merge join',
    task: 'Add a click of user 9, who does not exist. What should happen?',
    code: `const users = [[1, 'Asha'], [2, 'Ravi'], [3, 'Meera']];
const clicks = [[2, '/cart'], [1, '/home'], [2, '/pay'], [3, '/home']];

// The mappers mark each record. 0 = user, 1 = click, so the user comes first.
const records = [
  ...users.map(([id, name]) => [id, 0, name]),
  ...clicks.map(([id, url]) => [id, 1, url]),
].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

// The reducer keeps only one user in memory
let current = null;
for (const [id, kind, value] of records) {
  if (kind === 0) current = { id, name: value };
  else console.log(current.name, 'visited', value);
}`,
  },
  'streams/stream-time': {
    title: 'Windows and late events',
    task: 'Set the allowed delay to 30. Which event is counted now?',
    code: `const SIZE = 60, ALLOWED_DELAY = 10; // seconds
const events = [5, 42, 61, 58, 95, 130, 55]; // event times, in order of arrival

const windows = new Map();
let newest = 0;
for (const time of events) {
  newest = Math.max(newest, time);
  const start = Math.floor(time / SIZE) * SIZE;
  if (start + SIZE + ALLOWED_DELAY <= newest) {
    console.log('too late:', time, '(newest is ' + newest + ')');
    continue;
  }
  windows.set(start, (windows.get(start) || 0) + 1);
}
for (const [start, count] of windows) console.log(start + '-' + (start + SIZE) + 's:', count);`,
  },
  'future/end-to-end': {
    title: 'Pay only once',
    task: 'Create a new id for each attempt, as a bad client would. What happens to the balance?',
    code: `const balance = { asha: 100, rent: 0 };
const seen = new Set(); // in a database: a unique constraint

function pay(request) {
  if (seen.has(request.id)) return 'already done';
  seen.add(request.id);
  balance.asha -= request.amount;
  balance.rent += request.amount;
  return 'paid';
}

const request = { id: '7c1e0d52', amount: 25 }; // the id is made once, on the phone
for (let attempt = 1; attempt <= 3; attempt++) {
  console.log('attempt', attempt, pay(request));  // the answer gets lost, so it retries
}
console.log(balance);`,
  },
};
