import type { CodeLab } from './types';

/** Code labs by lesson key. All of them are additions by this course. */
export const labs: Record<string, CodeLab> = {
  'scale-to-millions/cache': {
    title: 'Cache-aside with expiry',
    task: 'Run it and count the database reads. Then change the TTL to 0 and compare.',
    code: `const db = { 12: 'Asha', 13: 'Ravi' };
const cache = new Map();
const TTL = 1000; // ms
let dbReads = 0;

function getUser(id) {
  const hit = cache.get(id);
  if (hit && hit.expires > Date.now()) return hit.value;
  dbReads++;
  const value = db[id];
  cache.set(id, { value, expires: Date.now() + TTL });
  return value;
}

for (let i = 0; i < 10; i++) getUser(12);
getUser(13);
console.log('requests: 11, database reads:', dbReads);`,
  },
  'estimation/estimate-qps-storage': {
    title: 'Back-of-the-envelope calculator',
    task: 'Change the inputs to a photo app with 100 million daily users and 2 MB photos.',
    code: `const dailyUsers = 150e6;
const actionsPerUser = 2;
const mediaShare = 0.1;
const mediaBytes = 1e6;

const qps = (dailyUsers * actionsPerUser) / 86400;
const perDay = dailyUsers * actionsPerUser * mediaShare * mediaBytes;

console.log('QPS:', Math.round(qps));
console.log('Peak QPS:', Math.round(qps * 2));
console.log('Per day:', perDay / 1e12, 'TB');
console.log('5 years:', (perDay * 365 * 5) / 1e15, 'PB');`,
  },
  'rate-limiter/bucket-algorithms': {
    title: 'Token bucket',
    task: 'Send a burst of 6, wait, then send 3 more. Change capacity and refill to see the effect.',
    code: `class TokenBucket {
  constructor(capacity, refillPerSecond) {
    this.capacity = capacity;
    this.refill = refillPerSecond;
    this.tokens = capacity;
    this.last = 0;
  }
  allow(now) { // time in seconds
    const added = (now - this.last) * this.refill;
    this.tokens = Math.min(this.capacity, this.tokens + added);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

const bucket = new TokenBucket(4, 1);
for (const t of [0, 0, 0, 0, 0, 0, 2.5, 2.5, 2.5]) {
  console.log('t=' + t + 's', bucket.allow(t) ? 'accepted' : '429');
}`,
  },
  'consistent-hashing/hash-ring': {
    title: 'A tiny hash ring',
    task: 'Add s4 to the list of servers and see which keys change owner.',
    code: `function hash(text) { // FNV-1a with a final mix
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function owner(key, servers) {
  const ring = servers
    .map((s) => ({ s, at: hash(s) }))
    .sort((a, b) => a.at - b.at);
  const at = hash(key);
  return (ring.find((p) => p.at >= at) ?? ring[0]).s;
}

const before = ['s0', 's1', 's2', 's3'];
const after = ['s0', 's1', 's2', 's3']; // add 's4' here
for (let i = 0; i < 8; i++) {
  const key = 'key' + i;
  const a = owner(key, before);
  const b = owner(key, after);
  console.log(key, a, a === b ? '' : '-> ' + b);
}`,
  },
  'key-value-store/vector-clocks': {
    title: 'Compare vector clocks',
    task: 'Predict each result before you run it. Then add your own pair.',
    code: `const covers = (y, x) =>
  Object.keys(x).every((s) => (y[s] ?? 0) >= x[s]);

function compare(x, y) {
  if (covers(x, y) && covers(y, x)) return 'equal';
  if (covers(y, x)) return 'y is newer';
  if (covers(x, y)) return 'x is newer';
  return 'conflict';
}

console.log(compare({ s0: 1, s1: 1 }, { s0: 1, s1: 2 }));
console.log(compare({ s0: 1, s1: 2 }, { s0: 2, s1: 1 }));
console.log(compare({ Sx: 2, Sy: 1 }, { Sx: 2, Sz: 1 }));`,
  },
  'unique-id-generator/snowflake': {
    title: 'Snowflake generator',
    task: 'Generate ids and check that they are unique and sorted.',
    code: `const EPOCH = 1288834974657n;
let last = 0n;
let seq = 0n;

function nextId(datacenter, machine) {
  let now = BigInt(Date.now());
  if (now < last) now = last; // clock moved back
  seq = now === last ? seq + 1n : 0n;
  if (seq > 4095n) { now += 1n; seq = 0n; }
  last = now;
  return ((now - EPOCH) << 22n) | (BigInt(datacenter) << 17n)
    | (BigInt(machine) << 12n) | seq;
}

const ids = Array.from({ length: 10000 }, () => nextId(10, 12));
console.log('first:', ids[0].toString());
console.log('unique:', new Set(ids).size === ids.length);
console.log('sorted:', ids.every((id, i) => i === 0 || id > ids[i - 1]));`,
  },
  'url-shortener/base-62': {
    title: 'Base 62 encode and decode',
    task: 'Check the examples from the book, then encode your own number.',
    code: `const digits = '0123456789abcdefghijklmnopqrstuvwxyz'
  + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function encode(n) {
  let out = '';
  do {
    out = digits[n % 62] + out;
    n = Math.floor(n / 62);
  } while (n > 0);
  return out;
}
const decode = (code) =>
  [...code].reduce((n, c) => n * 62 + digits.indexOf(c), 0);

console.log(encode(11157));
console.log(encode(2009215674938));
console.log(decode('zn9edcu'));`,
  },
  'web-crawler/url-frontier': {
    title: 'A polite crawl order',
    task: 'Change DELAY and see how the finish time grows for a site with many pages.',
    code: `const DELAY = 1; // seconds between requests to one host
const urls = ['a.com/1', 'a.com/2', 'a.com/3', 'b.com/1', 'c.com/1', 'b.com/2'];

const queues = new Map(); // host -> urls
for (const url of urls) {
  const host = url.split('/')[0];
  if (!queues.has(host)) queues.set(host, []);
  queues.get(host).push(url);
}

// One worker per host, so different hosts run in parallel.
const plan = [];
for (const [, list] of queues) {
  list.forEach((url, i) => plan.push({ t: i * DELAY, url }));
}
plan.sort((a, b) => a.t - b.t);
for (const p of plan) console.log('t=' + p.t + 's', p.url);`,
  },
  'news-feed/fanout': {
    title: 'Push, pull and hybrid',
    task: 'Compare the number of writes and reads. Change the celebrity limit.',
    code: `const CELEBRITY = 10000; // followers
const users = [
  { name: 'normal user', followers: 300 },
  { name: 'film star', followers: 40000000 },
];

for (const u of users) {
  const push = u.followers < CELEBRITY;
  console.log(u.name + ':', push ? 'push' : 'pull');
  console.log('  writes per post:', push ? u.followers : 1);
  console.log('  extra reads per feed load:', push ? 0 : 1);
}`,
  },
  'search-autocomplete/trie': {
    title: 'Trie with stored top queries',
    task: 'Add words, and look up other prefixes.',
    code: `const root = { next: {}, top: [] };

function insert(word, count) {
  let node = root;
  for (const c of word) {
    node = node.next[c] ??= { next: {}, top: [] };
    node.top.push([word, count]);
    node.top.sort((a, b) => b[1] - a[1]).splice(5);
  }
}
function suggest(prefix) {
  let node = root;
  for (const c of prefix) node = node?.next[c];
  return node ? node.top.map(([w, n]) => w + ' ' + n) : [];
}

const words = { tree: 10, try: 29, true: 35, toy: 14, wish: 25, win: 50 };
for (const [w, n] of Object.entries(words)) insert(w, n);
console.log('tr ->', suggest('tr'));
console.log('w ->', suggest('w'));
console.log('x ->', suggest('x'));`,
  },
  'google-drive/block-servers': {
    title: 'Delta sync',
    task: 'Change one word and see how many blocks are sent. Then insert a letter at the very start.',
    code: `const SIZE = 8;
const split = (text) => text.match(new RegExp('.{1,' + SIZE + '}', 'g'));

const before = 'The quick brown fox jumps over the lazy dog';
const after  = 'The quick brown cat jumps over the lazy dog';

const old = split(before);
const now = split(after);
const changed = now.filter((block, i) => block !== old[i]);

console.log('blocks:', now.length);
console.log('to upload:', changed.length, changed);`,
  },
};
