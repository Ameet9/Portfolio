import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'limiter-placement', figs: ['4-1', '4-2'], title: 'Inside the server, or in front of it',
    nodes: ['a|Client|0,0|user', 's|API servers + limiter|3.6,0|server|The limiter runs inside the API servers.', 'b|Client|0,1.4|user', 'm|Rate limiter|1.8,1.4|svc|Middleware that throttles before traffic reaches the API.', 't|API servers|3.6,1.4|server'],
    edges: ['a>s|HTTP request|1', 'b>m||2', 'm>t|allowed only|2'],
    groups: ['Server side|0,0,3.6,0', 'Middleware|0,1.4,3.6,1.4'],
    walk: ['Server side: requests reach the API servers, which count and reject.', 'Middleware: a separate layer rejects excess requests first.'],
  },
  {
    kind: 'seq', id: 'limiter-429', figs: ['4-3'], title: 'Three requests, limit of two per second',
    actors: ['Client', 'Rate limiter', 'API servers'],
    msgs: ['0>1|request 1', '1>2|forward', '0>1|request 2', '1>2|forward', '0>1|request 3', '1~0|429 Too Many Requests'],
    walk: ['The first two requests are forwarded. The third exceeds the limit within the same second and is answered with HTTP 429.'],
  },
  {
    kind: 'graph', id: 'token-bucket-flow', figs: ['4-4', '4-5'], title: 'Token bucket: refill, check, forward or drop',
    nodes: ['r|Refiller|2,0|worker|Adds 2 tokens per second in the example.', 'b|Bucket (max 4)|2,1.2|store|Holds up to 4 tokens. Extra tokens overflow.', 'o|Overflow|4,1.2|plain|Tokens that do not fit are lost.', 'q|Requests|0,2.5|user', 'd|Enough tokens?|2,2.5|decision', 'y|Forwarded|4,2.5|good', 'n|Dropped|2,3.8|bad'],
    edges: ['r>b|add tokens|1', 'b~o|if full|2', 'q>d||3', 'b>d|take 1 token|3', 'd>y|yes|4', 'd>n|no|5'],
    walk: ['The refiller adds tokens at a preset rate.', 'When the bucket is full, extra tokens overflow.', 'Each request needs one token.', 'With a token, the request goes through.', 'Without one, it is dropped.'],
  },
  {
    kind: 'panels', id: 'token-bucket-states', figs: ['4-6'], title: 'Bucket of 4, refilled with 4 per minute',
    panels: [
      { title: '1:00:00', lines: ['●●●● 4 tokens', '1 request → passes', 'left: ●●●'], tone: 'good' },
      { title: '1:00:05', lines: ['●●● 3 tokens', '3 requests → all pass', 'left: none'], tone: 'good' },
      { title: '1:00:20', lines: ['0 tokens', '1 request → dropped'], tone: 'bad' },
      { title: '1:01:00', lines: ['refill +4', '●●●● 4 tokens'], tone: 'info' },
    ],
    walk: ['Start with 4 tokens. One request uses one.', 'Three requests use the remaining three.', 'The bucket is empty, so the next request is dropped.', 'After one minute the bucket is refilled.'],
  },
  { kind: 'widget', widget: 'token-bucket', id: 'token-bucket-sim', figs: [], title: 'Try it: token bucket simulator', walk: ['Send requests quickly to empty the bucket, then wait for the refill. Change the capacity and rate to see how much burst is allowed.'] },
  {
    kind: 'graph', id: 'leaking-bucket', figs: ['4-7'], title: 'Leaking bucket: a queue with a fixed exit rate',
    nodes: ['r|Requests|0,0|user', 'd|Bucket full?|1.6,0|decision', 'q|FIFO queue|3.2,0|queue|Its length is the bucket size.', 'p|Processed|4.9,0|good', 'x|Dropped|1.6,1.4|bad'],
    edges: ['r>d||1', 'd>q|no|2', 'd>x|yes|3', 'q>p|fixed rate|4'],
    walk: ['A request arrives.', 'If the queue has room, it joins the end.', 'If the queue is full, it is dropped.', 'Requests leave at a constant rate, in arrival order.'],
  },
  {
    kind: 'stack', id: 'fixed-window-chart', figs: ['4-8'], title: 'Fixed window: at most 3 per second', limit: 'Limit: 3 per second',
    cols: [['1:00:00', 3, 0], ['1:00:01', 3, 3], ['1:00:02', 3, 1], ['1:00:03', 2, 0], ['1:00:04', 3, 2]],
    walk: ['Each column is one window with its own counter.', 'The first three requests pass. The rest are dropped until the next second.'],
  },
  {
    kind: 'stack', id: 'fixed-window-edge', figs: ['4-9'], title: 'Ten requests in one rolling minute', limit: 'Limit: 5 per minute. Counters reset at 2:01:00',
    cols: [['2:00:30', 3, 0], ['2:00:45', 2, 0], ['2:01:05', 1, 0], ['2:01:20', 4, 0]],
    walk: ['Times inside each half minute are illustrative.', 'The first two columns belong to one window (5 requests) and the last two to the next (5 requests).', 'Both windows are within the limit, but all 10 requests fall between 2:00:30 and 2:01:30.'],
  },
  { kind: 'widget', widget: 'window-compare', id: 'window-compare', figs: [], title: 'Try it: the same traffic under three window algorithms', walk: ['Pick a traffic pattern and compare how many requests each algorithm accepts. The edge burst shows the difference best.'] },
  {
    kind: 'panels', id: 'sliding-log', figs: ['4-10'], title: 'Sliding window log, 2 requests per minute',
    panels: [
      { title: '1:00:01 arrives', lines: ['log: 1:00:01', 'size 1 → allowed'], tone: 'good' },
      { title: '1:00:30 arrives', lines: ['log: 1:00:01', '1:00:30', 'size 2 → allowed'], tone: 'good' },
      { title: '1:00:50 arrives', lines: ['log: 1:00:01', '1:00:30', '1:00:50', 'size 3 → rejected'], tone: 'bad' },
      { title: '1:01:40 arrives', lines: ['removed: 1:00:01, 1:00:30', 'log: 1:00:50', '1:01:40', 'size 2 → allowed'], tone: 'good' },
    ],
    walk: ['The log is empty, so the first request passes.', 'The second brings the log to 2, which is still within the limit.', 'The third makes 3 and is rejected, but its timestamp stays in the log.', 'At 1:01:40 the window starts at 1:00:40. The two older entries are removed and the request passes.'],
  },
  {
    kind: 'panels', id: 'sliding-counter', figs: ['4-11'], title: 'Estimating the rolling minute',
    panels: [
      { title: 'Previous minute', lines: ['5 requests', '70% overlaps the rolling minute', '5 × 0.7 = 3.5'], tone: 'info' },
      { title: 'Current minute', lines: ['3 requests', '30% has passed', 'counts fully: 3'], tone: 'info' },
      { title: 'Rolling minute', lines: ['3 + 3.5 = 6.5', 'rounded down: 6', 'limit 7 → allowed'], tone: 'good' },
    ],
    walk: ['Weight the previous window by how much of it is still inside the rolling minute.', 'Add everything from the current window.', 'Compare the total with the limit.'],
  },
  {
    kind: 'graph', id: 'limiter-high-level', figs: ['4-12'], title: 'High-level architecture',
    nodes: ['c|Client|0,0|user', 'm|Rate limiter middleware|2,0|svc', 'a|API servers|4,0|server', 'r|Redis|2,1.5|cache|Stores the counters in memory.'],
    edges: ['c>m|request|1', 'm=r|read counter, INCR|2', 'm>a|under the limit|3', 'm>c|over: reject|4'],
    walk: ['The client sends a request to the middleware.', 'The middleware fetches the counter from Redis and checks the limit.', 'Under the limit, the request goes to the API servers and the counter is increased and saved.', 'At the limit, the request is rejected.'],
  },
  {
    kind: 'graph', id: 'limiter-detailed', figs: ['4-13'], title: 'Detailed design',
    nodes: ['c|Client|0,1.4|user', 'm|Rate limiter middleware|1.8,1.4|svc', 'k|Cached rules|3.4,0|cache', 'w|Workers|5,0|worker|Regularly pull rules from disk into the cache.', 'f|Rules on disk|5,1.3|store', 'a|API servers|3.6,1.4|server', 'r|Redis|3.4,2.7|cache|Counters and the timestamp of the last request.', 'q|Message queue|1.8,4|queue|Optional: keeps limited requests for later.', 'x|Dropped|0,4|bad'],
    edges: ['w>f|pull rules|1', 'w>k|store|1', 'c>m|request|2', 'm>k|load rules|3', 'm>r|counters|3', 'm>a|success|4', 'm~c|429|5', 'm~x|option 1|5', 'm~q|option 2|5'],
    walk: ['Workers copy rules from disk to the cache.', 'A request reaches the middleware first.', 'The middleware loads rules from the cache, and counters with the last request time from Redis.', 'If the request is within the limit, it goes to the API servers.', 'If not, the client receives 429, and the request is either dropped or sent to a queue.'],
  },
  {
    kind: 'seq', id: 'race-condition', figs: ['4-14'], title: 'A lost update',
    actors: ['Request 1', 'Redis counter', 'Request 2'],
    msgs: ['--counter = 3', '0>1|read → 3', '2>1|read → 3', '0>1|write 4', '2>1|write 4', '--counter = 4, but it should be 5'],
    walk: ['Both requests read 3 before either writes. Each writes 4, so one increment is lost.'],
  },
  {
    kind: 'graph', id: 'limiter-sync', figs: ['4-15'], title: 'Clients can land on any limiter',
    nodes: ['a|Client 1|0,0|user', 'b|Client 2|0,1.4|user', 'x|Rate limiter 1|2,0|svc', 'y|Rate limiter 2|2,1.4|svc', 'c|Client 1|3.6,0|user', 'd|Client 2|3.6,1.4|user', 'p|Rate limiter 1|5.6,0|svc', 'q|Rate limiter 2|5.6,1.4|svc'],
    edges: ['a>x||1', 'b>y||1', 'c>q||2', 'd>p||2'],
    groups: ['At first|0,0,2,1.4', 'Later|3.6,0,5.6,1.4'],
    walk: ['Client 1 uses limiter 1, client 2 uses limiter 2.', 'Later the clients are routed the other way. Without synchronisation, each limiter has no history for its new client.'],
  },
  {
    kind: 'graph', id: 'limiter-central', figs: ['4-16'], title: 'Shared counters in Redis',
    nodes: ['a|Client 1|0,0|user', 'b|Client 2|0,1.6|user', 'x|Rate limiter 1|2,0|svc', 'y|Rate limiter 2|2,1.6|svc', 'r|Redis|4,0.8|cache|One copy of every counter, shared by all limiters.'],
    edges: ['a>x||1', 'b>y||1', 'x>r||2', 'y>r||2'],
    walk: ['Clients can use any limiter.', 'All limiters read and update the same counters.'],
  },
  {
    kind: 'graph', id: 'edge-routing', figs: ['4-17'], title: 'Traffic goes to the closest edge',
    nodes: ['u|User in the UK|1.8,0|user', 'a|London edge|1.8,1.4|good|The closest location, so it answers with the lowest latency.', 'b|Dublin edge|0,1.4|cdn', 'c|Paris edge|3.6,1.4|cdn', 'd|Frankfurt edge|5.2,1.4|cdn'],
    edges: ['u>a|shortest path|1', 'a-b||2', 'a-c||2', 'c-d||2'],
    walk: ['The user is routed automatically to the nearest edge server. City names here are examples. The book shows a map of Europe.', 'Edge locations share data with each other using eventual consistency.'],
  },
];

export default diagrams;
