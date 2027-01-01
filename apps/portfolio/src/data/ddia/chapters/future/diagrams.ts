import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'chapter-map', figs: ['M12'], title: 'Map of chapter 12: roads into unknown land',
    nodes: ['h|Data harbour|2.5,0|dns|Ships arrive here from batch and stream processing.', 'u|Unbundling|0,1.3|svc', 'm|Materialized views|2.5,1.3|svc', 'p|Privacy and security|5,1.3|bad|Drawn as two dragons beside the road.', 's|Spreadsheets, reactive code|0,2.7|store', 'i|Index maintenance|2.5,2.7|svc', 't|Mountain of trust|5,2.7|good|Far away, at the edge of the unknown.'],
    edges: ['h>u||', 'h>m||', 'h>p|big data road|', 'u-s||', 'm-i||', 's-i||', 'p>t||'],
    walk: ['The left part is the "realm of dataflow", where everything derives from something else.', 'The road to trust leads past privacy and security.'],
  },
  {
    kind: 'seq', id: 'unfriend', figs: [], title: 'Two streams lose the order of cause and effect',
    actors: ['User', 'Friends service', 'Messages service', 'Notifications'],
    msgs: ['0>1|unfriend Sam', '0>2|send message to all friends', '2>3|new message', '--notifications still has Sam in the list', '3>3|notify Sam as well', '1>3|Sam is no longer a friend (late)'],
    walk: ['The user did it in the right order. But the two events took different ways, and the second was faster.'],
  },
  {
    kind: 'panels', id: 'dual-gauge', figs: [], title: 'Moving house without closing the line',
    panels: [
      { title: '1. Old only', lines: ['Everyone uses the old view'], tone: 'info' },
      { title: '2. Both', lines: ['Both views follow the same events', '5% of users, then 50%, use the new one', 'You can go back at any time'], tone: 'good' },
      { title: '3. New only', lines: ['The old view is removed'], tone: 'info' },
    ],
    walk: ['Like a track with three rails on which trains of both widths can run.'],
  },
  {
    kind: 'graph', id: 'inside-out', figs: [], title: 'The parts of a database as separate systems',
    nodes: ['w|Writes|0,1.3|user', 'd|Primary database|1.9,1.3|db', 'l|Log of changes|4,1.3|queue|Inside a database this would be the write-ahead log.', 's|Search server: an index|6.8,0|store', 'c|Cache: a materialized view|6.8,1.3|cache', 'a|Warehouse: a column index|6.8,2.6|store'],
    edges: ['w>d||1', 'd>l|changes|2', 'l>s||3', 'l>c||3', 'l>a||3'],
    walk: ['Writes go to one place.', 'Its changes become a log.', 'Each system is like an index type of one huge database, kept up to date from the log.'],
  },
  {
    kind: 'panels', id: 'ask-or-subscribe', figs: [], title: 'Two ways to get the exchange rate',
    panels: [
      { title: 'Ask each time', tone: 'bad', lines: ['Purchase arrives', 'Call the rate service, wait', 'Calculate', 'If the service is down: no purchase'] },
      { title: 'Subscribe', tone: 'good', lines: ['Rate changes arrive as a stream', 'Keep them in a local table', 'Purchase arrives: look it up locally', 'If the service is down: the last rate is still there'] },
    ],
    walk: ['The second way is a join of the purchases with the table of rates.'],
  },
  {
    kind: 'graph', id: 'write-read-path', figs: ['12-1'], title: 'Search: where writing and reading meet',
    nodes: ['a|Author|0,0|user', 's|Application|1.5,0|server', 'l|Split into words|3,0|svc', 'i|Search index|4.5,1|store|The meeting point of both paths.', 'q|Run the query|3,2|svc', 't|Application|1.5,2|server', 'r|Reader|0,2|user'],
    edges: ['a>s|new text|1', 's>l||1', 'l>i|words|2', 'r=t|search, results|3', 't=q||3', 'q=i|lists of documents|4'],
    walk: ['Write path: a text is saved.', 'Its words are added to the index at once, before anyone asks.', 'Read path: someone searches.', 'The query uses what the write path has prepared.'],
  },
  {
    kind: 'seq', id: 'double-tap', figs: [], title: 'One wish, two payments',
    actors: ['Phone', 'Server', 'Database'],
    msgs: ['0>1|pay 25', '1>2|transaction 1', '2~1|committed', '--the answer is lost on the way to the phone', '0>1|pay 25 (second tap)', '1>2|transaction 2', '2~1|committed', '1~0|done', '--50 were moved'],
    walk: ['No part did anything wrong. Only an id created on the phone can show that both taps mean the same payment.'],
  },
  {
    kind: 'graph', id: 'claims-log', figs: [], title: 'Who gets the username?',
    nodes: ['a|User 7: "asha"|0,0|user', 'b|User 9: "asha"|0,2|user', 'l|Partition for "asha"|2.4,1|queue|1: user 9. 2: user 7.', 'p|Processor|4.8,1|worker|One thread, one request after another.', 'o|9: yes, 7: no|7.2,1|good'],
    edges: ['a>l||1', 'b>l||1', 'l>p|in order|2', 'p>o||3'],
    walk: ['Requests for the same name go to the same partition.', 'The processor reads them in the order of the log.', 'The first gets the name and all others are refused.'],
  },
  {
    kind: 'graph', id: 'transfer-stages', figs: [], title: 'A transfer over three partitions without atomic commit',
    nodes: ['c|Client|0,1|user', 'r|Log: transfer 25, id 7c1e|2.1,1|queue|A single message, so it is either there or not.', 'p|Processor|4.2,1|worker|Deterministic: the same input always gives the same two messages.', 'a|Account A: −25, id 7c1e|6.9,0|db', 'b|Account B: +25, id 7c1e|6.9,2|db'],
    edges: ['c>r|one message|1', 'r>p||2', 'p>a|take|3', 'p>b|give|3'],
    walk: ['The request is stored as one message.', 'The processor reads it, perhaps twice after a crash.', 'It sends two instructions with the same id. The accounts ignore ids they have already seen.'],
  },
  {
    kind: 'panels', id: 'apologies', figs: [], title: 'Which apology would you like?',
    panels: [
      { title: 'Much coordination', tone: 'info', lines: ['"Sorry, we are not available right now."', 'Few wrong results', 'Slower, more outages'] },
      { title: 'Little coordination', tone: 'info', lines: ['"Sorry, we sold one too many."', 'Fast and available', 'Now and then something must be repaired'] },
    ],
    walk: ['You cannot avoid all apologies. Choose the cheaper mixture.'],
  },
  {
    kind: 'graph', id: 'audit-loop', figs: [], title: 'Calculate again and compare',
    nodes: ['e|Event log|0,1|queue|Protected by hashes.', 'a|Derived data in use|3,0|store', 'b|Calculated again|3,2|store', 'c|Equal?|5.6,1|decision', 'x|Alarm|7.6,1|bad'],
    edges: ['e>a|code|1', 'e>b|same code|2', 'a>c||3', 'b>c||3', 'c>x|no|4'],
    walk: ['The normal pipeline creates the derived data.', 'From time to time it is calculated again from the same events.', 'Both results are compared.', 'If they differ, there is a bug or damage somewhere.'],
  },
  {
    kind: 'graph', id: 'merkle', figs: [], title: 'A Merkle tree with four entries',
    nodes: ['r|Root: hash of H12 and H34|2.4,0|good', 'x|H12|0.9,1.2|svc', 'y|H34|3.9,1.2|svc', 'a|Entry 1|0,2.5|store', 'b|Entry 2|1.6,2.5|store', 'c|Entry 3|3.2,2.5|store', 'd|Entry 4|4.8,2.5|store'],
    edges: ['a>x||', 'b>x||', 'c>y||', 'd>y||', 'x>r||', 'y>r||'],
    walk: ['If one entry changes, all hashes above it change as well.', 'To prove that entry 1 belongs to the tree, you only need the hash of entry 2 and H34.'],
  },
  {
    kind: 'graph', id: 'feedback-loop', figs: [], title: 'A spiral that feeds itself',
    nodes: ['a|Bills not paid|2.5,0|start', 'b|Credit score falls|5,1.2|bad', 'c|No job offers|2.5,2.4|bad', 'd|Less money|0,1.2|bad'],
    edges: ['a>b||1', 'b>c|employers check it|2', 'c>d||3', 'd>a||4'],
    walk: ['A misfortune leads to unpaid bills.', 'The score falls, and employers see it.', 'Without a job there is less money.', 'So more bills stay unpaid, and it starts again.'],
  },
  {
    kind: 'panels', id: 'data-risk', figs: [], title: 'Who may get your collected data one day?',
    panels: [
      { title: 'Outside', tone: 'bad', lines: ['Criminals who break in', 'Foreign secret services'] },
      { title: 'Inside', tone: 'bad', lines: ['Employees who leak it', 'New owners with other values', 'A buyer after bankruptcy'] },
      { title: 'The state', tone: 'bad', lines: ['Today’s authorities', 'Every future government'] },
    ],
    walk: ['Data that was never collected, or has been deleted, cannot be misused.'],
  },
];

export default diagrams;
