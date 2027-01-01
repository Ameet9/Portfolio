import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'chapter-map', figs: ['M11'], title: 'Map of chapter 11: where streams come from and go to',
    nodes: ['q|Message queues|0,0|queue|JMS and AMQP.', 's|Sensors and users|0,1.3|user', 'd|Databases|0,2.6|db|Change data capture and event sourcing.', 'l|Logs: Kafka|2.4,1.3|queue|The "forest of logs". The event stream flows from here.', 'a|Stream analytics|5,0|svc|Flink, Storm, Spark Streaming. Windows and time.', 'p|Event patterns|5,1.3|svc|Complex event processing.', 'v|Materialized views|5,2.6|store'],
    edges: ['q>l||', 's>l||', 'd>l||', 'l>a||', 'l>p||', 'l>v||'],
    walk: ['The book draws a river that starts in the mountains of logs and flows past a clock tower and a window.'],
  },
  {
    kind: 'panels', id: 'balance-or-fanout', figs: ['11-1'], title: 'Share the work, or give it to everyone',
    panels: [
      { title: 'a. Load balancing', tone: 'info', lines: ['Broker has m1, m2, m3, m4', 'Consumer 1 gets m2, m4', 'Consumer 2 gets m1, m3'] },
      { title: 'b. Fan-out', tone: 'good', lines: ['Broker has m1, m2, m3, m4', 'Consumer 1 gets m1, m2, m3, m4', 'Consumer 2 gets m1, m2, m3, m4'] },
    ],
    walk: ['Left: each message is handled once. Right: every consumer sees everything.'],
  },
  {
    kind: 'seq', id: 'redelivery', figs: ['11-2'], title: 'A crash changes the order',
    actors: ['Broker', 'Consumer 1', 'Consumer 2'],
    msgs: ['0>2|m1', '0>1|m2', '2~0|m1 done', '0>2|m3', '1~0|m2 done', '0>1|m4', '--consumer 2 crashes with m3', '1~0|m4 done', '0>1|m3 again', '1~0|m3 done', '0>1|m5'],
    walk: ['Consumer 1 handles m4, m3, m5, which is not the order in which they were sent.'],
  },
  {
    kind: 'graph', id: 'topic-partitions', figs: ['11-3'], title: 'Two topics, their partitions and a consumer group',
    nodes: ['p|Producer 1|0,0.5|user', 'q|Producer 2|0,1.5|user', 'a|Topic A, partition 0: 1 to 10|2.9,0|queue', 'b|Topic A, partition 1: 1 to 8|2.9,1|queue', 'c|Topic B, partition 0: 1 to 4|2.9,2|queue', 'd|Topic B, partition 1: 1 to 7|2.9,3|queue', 'e|Topic B, partition 2: 1 to 12|2.9,4|queue', 'x|Consumer 1|6,2.5|worker|Offsets: partition 0 at 4, partition 1 at 5.', 'y|Consumer 2|6,4|worker|Offset: partition 2 at 9.'],
    edges: ['p>a|append|1', 'q>a|append|1', 'q>d|append|1', 'c>x|read from 4|2', 'd>x|read from 5|2', 'e>y|read from 9|2'],
    groups: ['Consumer group|5.4,2,6.6,4.5'],
    walk: ['Producers add to the end of a partition.', 'In the group each partition belongs to exactly one consumer, which remembers its offset.'],
  },
  {
    kind: 'seq', id: 'dual-writes', figs: ['11-4'], title: 'Two clients, two systems, two results',
    actors: ['Client 1', 'Database', 'Search index', 'Client 2'],
    msgs: ['0>1|set X = A', '3>1|set X = B', '3>2|set X = B', '0>2|set X = A', '--database has B, search index has A'],
    walk: ['Both systems did everything right. Only the order was different, and nobody notices.'],
  },
  {
    kind: 'graph', id: 'cdc', figs: ['11-5'], title: 'One database leads, the others follow its log',
    nodes: ['a|Client 1|0,0|user', 'b|Client 2|0,2|user', 'd|Database|2,1|db|The system of record. It decides the order.', 'l|Log: X = A, X = B|4.2,1|queue', 's|Search index|6.8,0|store', 'w|Data warehouse|6.8,2|store'],
    edges: ['a>d|X = A|1', 'b>d|X = B|1', 'd>l|changes|2', 'l>s|apply in order|3', 'l>w|apply in order|3'],
    walk: ['Both clients write only to the database.', 'Its changes go to a log in the order in which they happened.', 'All others apply them in the same order and end with X = B.'],
  },
  {
    kind: 'panels', id: 'compaction', figs: [], title: 'Keep only the last value per key',
    panels: [
      { title: 'Before', lines: ['0: u1 = Pune', '1: u2 = Delhi', '2: u1 = Mumbai', '3: u3 = Goa', '4: u2 = deleted', '5: u1 = Chennai'] },
      { title: 'After', tone: 'good', lines: ['3: u3 = Goa', '5: u1 = Chennai', 'u2 is gone after a while'] },
    ],
    walk: ['Whoever reads the compacted log from the start gets the complete current content.'],
  },
  {
    kind: 'graph', id: 'cart-events', figs: [], title: 'The cart is the result of its events',
    nodes: ['a|+2 pens|0,0|queue', 'b|+1 book|1.6,0|queue', 'c|−1 pen|3.2,0|queue', 'd|−1 book|4.8,0|queue', 's|Cart: 1 pen|2.4,1.7|good', 't|Also known: the book was considered|5.6,1.7|store'],
    edges: ['a>b||', 'b>c||', 'c>d||', 'd>s|apply all|1', 'd>t|analysis|2'],
    walk: ['Applying all four events gives the current cart.', 'The events also tell that someone was interested in the book. A plain table would have forgotten that.'],
  },
  {
    kind: 'graph', id: 'command-event', figs: [], title: 'From a wish to a fact',
    nodes: ['u|"Reserve seat 12"|0,0.8|user|A command.', 'c|Is it free?|2.3,0.8|decision|Checked before anything is written.', 'e|"Seat 12 was reserved"|4.9,0|good|An event. Nobody can reject it any more.', 'x|Refused|4.9,1.7|bad', 'l|Event log|7.4,0|queue'],
    edges: ['u>c||1', 'c>e|yes|2', 'c>x|no|2', 'e>l|append|3'],
    walk: ['A command arrives.', 'The application checks it and accepts or refuses.', 'Only accepted commands become events in the log.'],
  },
  {
    kind: 'panels', id: 'state-and-stream', figs: ['11-6'], title: 'State and stream can be turned into each other',
    panels: [
      { title: 'From stream to state', tone: 'good', lines: ['Add up all changes until now', '+100, −30, +5 gives 75', 'In mathematics: integrate over time'] },
      { title: 'From state to stream', tone: 'info', lines: ['Note each change of the state', '0, 100, 70, 75 gives +100, −30, +5', 'In mathematics: differentiate by time'] },
    ],
    walk: ['If you keep the stream, you can calculate the state at any moment.'],
  },
  {
    kind: 'panels', id: 'query-reversed', figs: [], title: 'Who stays and who passes by?',
    panels: [
      { title: 'Database', tone: 'info', lines: ['Data is stored', 'A query comes, gets an answer and is forgotten'] },
      { title: 'Stream search and CEP', tone: 'good', lines: ['Queries are stored', 'An event comes, is compared with all queries and moves on'] },
    ],
    walk: ['"Tell me when a flat with three rooms appears" is a stored query.'],
  },
  {
    kind: 'panels', id: 'false-peak', figs: ['11-7'], title: 'Requests per second around a restart',
    panels: [
      { title: 'By processing time', tone: 'bad', lines: ['Before: 10', 'During the restart: 0', 'Catching up: 18', 'After: 10'] },
      { title: 'By event time', tone: 'good', lines: ['Before: 10', 'During the restart: 10', 'Then: 10', 'After: 10'] },
    ],
    walk: ['Users sent ten requests a second all the time. The dip and the peak exist only because the processor was restarted.'],
  },
  { kind: 'widget', widget: 'windows', id: 'windows-try', figs: [], title: 'Try it: put events into windows', walk: ['Choose a kind of window and see which events are counted together.'] },
  {
    kind: 'seq', id: 'search-click-join', figs: [], title: 'Joining searches with clicks',
    actors: ['Search events', 'Join with one hour of state', 'Output'],
    msgs: ['0>1|session 7: "red shoes"', '0>1|session 8: "umbrella"', '--a click event for session 7 arrives', '1>2|session 7: clicked', '--one hour later, no click for session 8', '1>2|session 8: not clicked'],
    walk: ['The join remembers searches until a click arrives or the hour is over.'],
  },
  {
    kind: 'graph', id: 'checkpoint', figs: [], title: 'Going back to the last checkpoint',
    nodes: ['i|Input log: 1 to 9|0,0.4|queue', 'p|Operator, count = 9|2.6,0.4|bad|Crashes after event 9.', 'c|Checkpoint: offset 6, count = 6|2.6,2|store', 'n|New operator|5.6,2|good', 'o|Output|5.6,0.4|store'],
    edges: ['i>p||1', 'p>c|save now and then|2', 'p>o||', 'c>n|restore|3', 'n>o|events 7, 8, 9 again|4'],
    walk: ['The operator counts events.', 'After event 6 it saved its state together with the offset.', 'After the crash a new one starts with this state.', 'It repeats events 7 to 9. The state is right, but anything already sent outside is sent twice.'],
  },
  {
    kind: 'seq', id: 'idempotent-write', figs: [], title: 'The same message twice, one effect',
    actors: ['Log', 'Consumer', 'Database'],
    msgs: ['0>1|offset 41: +50', '1>2|balance 150, last offset 41', '--the consumer crashes before it saves its position', '0>1|offset 41: +50 (again)', '1>2|read last offset', '2~1|41', '--41 is already done, so skip it'],
    walk: ['Value and offset are stored in the same transaction. So they can never contradict each other.'],
  },
];

export default diagrams;
