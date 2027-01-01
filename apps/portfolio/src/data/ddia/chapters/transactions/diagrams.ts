import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M7'], title: 'The land of isolation levels',
    panels: [
      { title: 'Read committed', lines: ['Row-level locking', 'No dirty reads, no dirty writes', 'Temple of multi-object atomicity'] },
      { title: 'Snapshot isolation', tone: 'info', lines: ['MVCC', 'No read skew, no lost updates'] },
      { title: 'Serializable', tone: 'good', lines: ['No write skew, no phantoms', 'Pessimistic: two-phase locking', 'Optimistic: serializable snapshot isolation', 'Actual serial execution'] },
    ],
    walk: ['The further inland you go on the book’s map, the more problems are prevented.'],
  },
  {
    kind: 'panels', id: 'acid-panels', figs: [], title: 'What each letter promises',
    panels: [
      { title: 'Atomicity', tone: 'good', lines: ['A fault undoes all writes', 'You can retry safely'] },
      { title: 'Consistency', lines: ['Your rules stay true', 'Mostly your own job'] },
      { title: 'Isolation', tone: 'info', lines: ['Parallel transactions do not disturb each other', 'Comes in several strengths'] },
      { title: 'Durability', tone: 'good', lines: ['Committed data survives a crash', 'Disk, replicas and backups'] },
    ],
    walk: ['A, I and D come from the database. C comes from how you use them.'],
  },
  {
    kind: 'seq', id: 'counter-race', figs: ['7-1'], title: 'Two increments, one is lost',
    actors: ['User 1', 'Database', 'User 2'],
    msgs: ['0>1|get counter', '1~0|42', '2>1|get counter', '1~2|42', '--both compute 42 + 1 = 43', '0>1|set counter = 43', '1~0|ok', '2>1|set counter = 43', '1~2|ok'],
    walk: ['The counter should be 44 but is 43. User 2 overwrote the change of user 1.'],
  },
  {
    kind: 'seq', id: 'dirty-read-mail', figs: ['7-2'], title: 'A reader sees half of a transaction',
    actors: ['User 1', 'Database', 'User 2'],
    msgs: ['0>1|insert email, unread', '1~0|ok', '2>1|show my emails', '1~2|"Hello", unread', '2>1|how many unread?', '1~2|0', '0>1|unread = unread + 1', '1~0|ok'],
    walk: ['User 2 sees the new email but the old counter. This is a dirty read.'],
  },
  {
    kind: 'seq', id: 'atomicity-mail', figs: ['7-3'], title: 'A fault in the middle',
    actors: ['User 1', 'Database'],
    msgs: ['0>1|insert email, unread', '1~0|ok', '0>1|unread = unread + 1', '--crash, full disk or lost connection', '1~0|error or timeout', '--the inserted email is rolled back'],
    walk: ['Atomicity removes the email again, so the mailbox and its counter still match.'],
  },
  {
    kind: 'seq', id: 'no-dirty-read', figs: ['7-4'], title: 'No dirty reads',
    actors: ['User 1', 'Database', 'User 2'],
    msgs: ['0>1|set x = 3', '1~0|ok', '2>1|get x', '1~2|2', '0>1|set y = 3', '1~0|ok', '2>1|get x', '1~2|2', '0>1|commit', '2>1|get x', '1~2|3'],
    walk: ['Until user 1 commits, everyone else sees the old value 2.'],
  },
  {
    kind: 'seq', id: 'dirty-write', figs: ['7-5'], title: 'Dirty writes mix up two purchases',
    actors: ['Alice', 'Listings', 'Invoices', 'Bob'],
    msgs: ['0>1|buyer = Alice', '1~0|ok', '3>1|buyer = Bob', '1~3|ok', '3>2|recipient = Bob', '2~3|ok', '3>2|commit', '0>2|recipient = Alice', '2~0|ok', '0>2|commit', '--car to Bob, bill to Alice'],
    walk: ['Bob overwrote Alice’s uncommitted listing, and Alice then overwrote Bob’s invoice.'],
  },
  {
    kind: 'seq', id: 'read-skew', figs: ['7-6'], title: 'Read skew: 100 dollars seem to vanish',
    actors: ['Alice', 'Account 1', 'Account 2', 'Transfer'],
    msgs: ['0>1|balance?', '1~0|500', '3>1|+ 100, now 600', '1~3|ok', '3>2|- 100, now 400', '2~3|ok', '3>2|commit', '0>2|balance?', '2~0|400', '--500 + 400 = 900'],
    walk: ['Alice read account 1 before the transfer and account 2 after it.'],
  },
  {
    kind: 'graph', id: 'mvcc', figs: ['7-7'], title: 'Row versions after transaction 13 moved 100',
    nodes: ['t|Transaction 12 reads|0,1.5|user|Started before 13.', 'a1|Account 1: 500 (created 3, deleted 13)|3,0|good', 'a2|Account 1: 600 (created 13)|3,1|bad|Invisible to 12, because 13 started later.', 'b1|Account 2: 500 (created 5, deleted 13)|3,2|good', 'b2|Account 2: 400 (created 13)|3,3|bad|Invisible to 12.'],
    edges: ['t>a1|sees 500|1', 't>b1|sees 500|2'],
    walk: ['Transaction 12 sees the version created by 3. The deletion by 13 is ignored, because 13 is newer.', 'The same for account 2. The total is 1,000, as it should be.'],
  },
  { kind: 'widget', widget: 'isolation', id: 'isolation-try', figs: [], title: 'Try it: the same race at different levels', walk: ['Choose an isolation level and see which problems it prevents.'] },
  {
    kind: 'seq', id: 'write-skew', figs: ['7-8'], title: 'Write skew: nobody is on call',
    actors: ['Alice', 'Database', 'Bob'],
    msgs: ['0>1|how many on call?', '1~0|2 (Alice, Bob)', '2>1|how many on call?', '1~2|2 (Alice, Bob)', '0>1|Alice: on_call = false', '2>1|Bob: on_call = false', '0>1|commit', '2>1|commit', '--Alice, Bob and Carol are all off call'],
    walk: ['Both checks are correct for their snapshot. Together the changes break the rule.'],
  },
  {
    kind: 'panels', id: 'three-ways', figs: [], title: 'Three ways to be serializable',
    panels: [
      { title: 'Serial execution', lines: ['One transaction at a time', 'In memory, short, one core'] },
      { title: 'Two-phase locking', lines: ['Wait if there might be a conflict', 'Slow under contention'] },
      { title: 'Serializable snapshot isolation', tone: 'good', lines: ['Run, then check at commit', 'Abort and retry on conflict'] },
    ],
    walk: ['The next lessons look at each.'],
  },
  {
    kind: 'panels', id: 'interactive-vs-procedure', figs: ['7-9'], title: 'Interactive transaction and stored procedure',
    panels: [
      { title: 'Interactive', tone: 'bad', lines: ['App: how many on call?', 'network', 'Database: 2', 'network', 'App: 2 or more, so update', 'network', 'Database: ok'] },
      { title: 'Stored procedure', tone: 'good', lines: ['App: run take_off_call_if_safe(Bob, 1234)', 'network', 'Database: count, check, update', 'network', 'App: ok'] },
    ],
    walk: ['The interactive version waits for the network between each step. The procedure crosses the network once.'],
  },
  {
    kind: 'graph', id: 'two-phases', figs: [], title: 'The two phases of 2PL',
    nodes: ['a|Lock A (shared)|0,0|svc', 'b|Lock B (exclusive)|2,0|svc', 'c|Work|4,0|worker', 'd|Commit: release all|6,0|good'],
    edges: ['a>b||1', 'b>c||1', 'c>d||2'],
    groups: ['Phase 1: collect locks|0,0,4,0', 'Phase 2|6,0,6,0'],
    walk: ['While it runs, the transaction only collects locks.', 'At commit or abort it releases all of them at once.'],
  },
  {
    kind: 'seq', id: 'ssi-stale-read', figs: ['7-10'], title: 'Case 1: reading a version that is being replaced',
    actors: ['Transaction 42', 'Database', 'Transaction 43'],
    msgs: ['0>1|how many on call? 2', '0>1|Alice: on_call = false', '2>1|how many on call?', '1~2|2, ignoring 42’s uncommitted write', '--the database remembers this', '2>1|Bob: on_call = false', '0>1|commit: ok', '2>1|commit', '1~2|ABORT, please retry'],
    walk: ['When 43 wants to commit, the write it ignored has been committed. Its premise is no longer true.'],
  },
  {
    kind: 'seq', id: 'ssi-later-write', figs: ['7-11'], title: 'Case 2: a write after the read',
    actors: ['Transaction 42', 'Database', 'Transaction 43'],
    msgs: ['0>1|how many on call? 2', '2>1|how many on call? 2', '--index entry 1234: read by 42 and 43', '0>1|Alice: on_call = false', '--affects the read by 43', '2>1|Bob: on_call = false', '--affects the read by 42', '0>1|commit: ok', '2>1|commit', '1~2|ABORT, please retry'],
    walk: ['Nobody waits. The first to commit wins, and the second has to repeat its work.'],
  },
];

export default diagrams;
