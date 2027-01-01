import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M8'], title: 'The sea monster of distributed systems',
    panels: [
      { title: 'Unbounded network delay', tone: 'bad', lines: ['Packets are lost or late', 'No answer tells you nothing'] },
      { title: 'Process pauses', tone: 'bad', lines: ['A node stops at any moment', 'It does not notice'] },
      { title: 'Clock error', tone: 'bad', lines: ['Clocks drift and jump', 'Each machine has its own time'] },
    ],
    walk: ['In the book a giant octopus drags a ship down, each arm being one of these problems, while the "harsh winds of reality" blow.'],
  },
  {
    kind: 'panels', id: 'no-answer', figs: ['8-1'], title: 'Three failures that look the same to the client',
    panels: [
      { title: 'a. Request lost', tone: 'bad', lines: ['Client sends', 'The network loses it', 'Client sees: nothing'] },
      { title: 'b. Node down', tone: 'bad', lines: ['Client sends', 'The service does not respond', 'Client sees: nothing'] },
      { title: 'c. Answer lost', tone: 'bad', lines: ['Client sends', 'The service does the work and says ok', 'The network loses the answer', 'Client sees: nothing'] },
    ],
    walk: ['In case c the work was done. The client cannot know.'],
  },
  {
    kind: 'graph', id: 'switch-queue', figs: ['8-2'], title: 'Three senders fill one queue',
    nodes: ['a|Port 1|0,0|server', 'b|Port 2|0,1.1|server', 'd|Port 4|0,2.2|server', 's|Switch|2,1.1|lb', 'q|Queue for port 3|4,1.1|queue|Grows as long as more arrives than can be sent. When it is full, packets are dropped.', 'o|Port 3|6,1.1|server'],
    edges: ['a>s||1', 'b>s||1', 'd>s||1', 's>q|all for port 3|2', 'q>o|one at a time|3'],
    walk: ['Ports 1, 2 and 4 all send to port 3 at once.', 'The switch must put the packets in a queue.', 'They leave one by one, so some wait a long time.'],
  },
  {
    kind: 'panels', id: 'two-clocks', figs: [], title: 'Choose the right clock',
    panels: [
      { title: 'Time-of-day clock', tone: 'info', lines: ['"When?"', 'May jump back', 'Dates, expiry, logs'] },
      { title: 'Monotonic clock', tone: 'good', lines: ['"How long?"', 'Only moves forward', 'Timeouts, response times'] },
    ],
    walk: ['If you subtract two times on one machine, you want the monotonic clock.'],
  },
  {
    kind: 'seq', id: 'clock-order', figs: ['8-3'], title: 'The later write has the earlier timestamp',
    actors: ['Client A', 'Node 1', 'Node 2', 'Node 3', 'Client B'],
    msgs: ['0>1|set x = 1', '1~0|ok', '1>3|x = 1, time 42.004', '4>3|x = x + 1', '3~4|ok', '3>2|x = 2, time 42.003', '1>2|x = 1, time 42.004', '--node 2 keeps x = 1 and drops x = 2'],
    walk: ['Node 3’s clock is a little behind node 1’s. B’s increment came later but carries an earlier time, so it is lost.'],
  },
  {
    kind: 'panels', id: 'truetime', figs: [], title: 'When is the order certain?',
    panels: [
      { title: 'Intervals overlap', tone: 'bad', lines: ['A: 10.300 to 10.307', 'B: 10.304 to 10.311', 'Order unknown'] },
      { title: 'Intervals apart', tone: 'good', lines: ['A: 10.300 to 10.307', 'B: 10.308 to 10.315', 'A was certainly first'] },
    ],
    walk: ['Spanner waits about 7 ms before committing A, so any later B falls in the second case.'],
  },
  {
    kind: 'seq', id: 'pause', figs: [], title: 'A pause between the check and the action',
    actors: ['Old leader', 'Other nodes', 'New leader'],
    msgs: ['--old leader checks: lease is valid', '--old leader is paused for 15 seconds', '1>1|lease expired', '1>2|you are leader now', '--old leader wakes up', '0>1|writes as if still leader'],
    walk: ['For the old leader no time seems to have passed.'],
  },
  {
    kind: 'seq', id: 'bad-lock', figs: ['8-4'], title: 'A lease without protection corrupts a file',
    actors: ['Lock service', 'Client 1', 'Client 2', 'Storage'],
    msgs: ['1>0|get lease', '0~1|ok', '--client 1 is paused by garbage collection', '--the lease expires', '2>0|get lease', '0~2|ok', '2>3|write data', '3~2|ok', '--client 1 continues', '1>3|write data: the file is corrupted'],
    walk: ['Client 1 believes it still holds the lease. Nothing stops its late write.'],
  },
  {
    kind: 'seq', id: 'fencing', figs: ['8-5'], title: 'Fencing tokens stop the late write',
    actors: ['Lock service', 'Client 1', 'Client 2', 'Storage'],
    msgs: ['1>0|get lease', '0~1|ok, token 33', '--client 1 is paused, the lease expires', '2>0|get lease', '0~2|ok, token 34', '2>3|write with token 34', '3~2|ok', '--client 1 continues', '1>3|write with token 33', '3~1|rejected: old token'],
    walk: ['The storage has already seen 34, so it refuses 33.'],
  },
  {
    kind: 'graph', id: 'generals', figs: [], title: 'One traitor among four generals',
    nodes: ['t|Traitor|2,0|bad', 'a|General A|0,1.6|user', 'b|General B|2,1.6|user', 'c|General C|4,1.6|user'],
    edges: ['t>a|attack|1', 't>b|retreat|1', 't>c|attack|1', 'a=b|compare|2', 'b=c|compare|2'],
    walk: ['The traitor tells each general something different.', 'The loyal ones exchange what they heard. With three honest out of four they can still agree.'],
  },
  {
    kind: 'panels', id: 'safety-liveness', figs: [], title: 'Safety and liveness',
    panels: [
      { title: 'Safety', tone: 'info', lines: ['Nothing bad happens', 'Must always hold', 'Once broken, it stays broken', 'Example: tokens are unique'] },
      { title: 'Liveness', tone: 'good', lines: ['Something good happens eventually', 'May need conditions', 'Can still come true later', 'Example: every request gets an answer'] },
    ],
    walk: ['The word "eventually" is a good sign of a liveness property.'],
  },
];

export default diagrams;
