import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'architectures', figs: [], title: 'Three ways to use more hardware',
    panels: [
      { title: 'Shared memory', lines: ['One big machine', 'Simple', 'Cost grows faster than power'] },
      { title: 'Shared disk', lines: ['Several machines, one set of disks', 'Used in some warehouses', 'Locks limit growth'] },
      { title: 'Shared nothing', tone: 'good', lines: ['Independent nodes', 'Normal hardware and network', 'Can span regions'] },
    ],
    walk: ['The rest of this part is about shared-nothing systems.'],
  },
  {
    kind: 'graph', id: 'partition-and-replica', figs: ['II-1'], title: 'Two partitions with two replicas each',
    nodes: ['a|Partition 1, replica 1|0,0|db|Keys 136, 211, 377', 'b|Partition 2, replica 1|3,0|db|Keys 629, 696, 858', 'c|Partition 1, replica 2|0,1.5|db|The same keys: 136, 211, 377', 'd|Partition 2, replica 2|3,1.5|db|The same keys: 629, 696, 858'],
    edges: ['a=c|copy of the same data|1', 'b=d|copy of the same data|1'],
    walk: ['Left and right hold different data (partitioning). Top and bottom hold the same data (replication).'],
  },
  {
    kind: 'panels', id: 'chapter-map', figs: ['M5'], title: 'The land of replication',
    panels: [
      { title: 'Single-leader replication', lines: ['PostgreSQL, MySQL, Oracle, SQL Server', 'MongoDB, RethinkDB', 'Beware the pit of failover'] },
      { title: 'Multi-leader replication', tone: 'info', lines: ['CouchDB, calendar sync', 'Google Docs, Etherpad'] },
      { title: 'Leaderless replication', tone: 'good', lines: ['Cassandra, Riak, Voldemort', 'CRDTs, quorum harbour'] },
      { title: 'Around it', lines: ['Forest of consistency models', 'Bay of causality'] },
    ],
    walk: ['The book’s map has one region for each of the three approaches.'],
  },
  {
    kind: 'graph', id: 'leader-based', figs: ['5-1'], title: 'Leader-based replication',
    nodes: ['u|User 1234|0,0.8|user|Changes their profile picture.', 'l|Leader|2,0.8|db', 'f1|Follower 1|4.4,0|db', 'f2|Follower 2|4.4,1.6|db', 'v|User 2345|6.4,1.6|user|Looks at the profile of user 1234.'],
    edges: ['u>l|write|1', 'l>f1|replication log|2', 'l>f2|replication log|2', 'v>f2|read|3'],
    walk: ['All writes go to the leader: set picture_url to me-new.jpg.', 'The leader sends the change: table users, key 1234, column picture_url, old and new value.', 'Reads can go to any replica.'],
  },
  {
    kind: 'seq', id: 'sync-async', figs: ['5-2'], title: 'One synchronous and one asynchronous follower',
    actors: ['User 1234', 'Leader', 'Follower 1 (sync)', 'Follower 2 (async)'],
    msgs: ['0>1|update picture', '1>2|data change', '1>3|data change', '2~1|ok', '1~0|ok, saved', '--follower 2 may take much longer', '3~1|ok'],
    walk: ['The leader waits for follower 1 before it tells the user "ok".', 'It does not wait for follower 2.'],
  },
  {
    kind: 'graph', id: 'new-follower', figs: [], title: 'Setting up a new follower',
    nodes: ['l|Leader|0,0|db', 's|Snapshot at position 5000|2.4,0|store', 'f|New follower|4.8,0|db', 'g|Log after 5000|2.4,1.4|queue'],
    edges: ['l>s|snapshot|1', 's>f|copy|2', 'l>g||3', 'g>f|catch up|3'],
    walk: ['Take a consistent snapshot and note its position in the log.', 'Copy it to the new node.', 'Apply all changes after that position until the follower has caught up.'],
  },
  {
    kind: 'graph', id: 'failover-steps', figs: [], title: 'Failover',
    nodes: ['o|Old leader|0,0|bad|No answer for 30 seconds.', 'f1|Follower 1: becomes leader|2.6,0|good|Has the newest data.', 'f2|Follower 2|5.2,0|db', 'c|Clients|2.6,1.5|user'],
    edges: ['o~f1|1. timeout|1', 'f2>f1|2. votes, then follows|2', 'c>f1|3. writes go here|3'],
    walk: ['The others notice that the leader does not answer.', 'They choose the replica with the newest data.', 'Clients and followers switch. The old leader must come back as a follower.'],
  },
  {
    kind: 'panels', id: 'log-types', figs: [], title: 'Four kinds of replication log',
    panels: [
      { title: 'Statement', tone: 'bad', lines: ['Sends the SQL text', 'NOW() and RAND() break it'] },
      { title: 'Write-ahead log', lines: ['Sends changed bytes', 'Exact, but same version needed'] },
      { title: 'Logical (rows)', tone: 'good', lines: ['Sends changed rows', 'Works across versions'] },
      { title: 'Trigger', lines: ['Your own code', 'Flexible, slower'] },
    ],
    walk: ['From the top level, the SQL text, down to bytes on disk, and back up to rows.'],
  },
  {
    kind: 'seq', id: 'stale-read', figs: ['5-3'], title: 'A write followed by a read from an old replica',
    actors: ['User 1234', 'Leader', 'Follower 1', 'Follower 2'],
    msgs: ['0>1|insert comment "Sounds good!"', '1~0|ok', '1>2|insert', '0>3|show comments', '3~0|no results!', '1>3|insert arrives too late'],
    walk: ['The user’s comment is saved, but the follower they read from has not received it yet.'],
  },
  {
    kind: 'seq', id: 'backward-time', figs: ['5-4'], title: 'Time appears to go backwards',
    actors: ['User 1234', 'Leader', 'Follower 1', 'Follower 2', 'User 2345'],
    msgs: ['0>1|insert comment', '1~0|ok', '1>2|insert (fast)', '4>2|show comments', '2~4|1 result', '4>3|show comments', '3~4|no results!', '1>3|insert (slow)'],
    walk: ['User 2345 first reads from a fresh follower, then from one that is behind. The comment vanishes.'],
  },
  {
    kind: 'seq', id: 'answer-first', figs: ['5-5'], title: 'The observer hears the answer first',
    actors: ['Mr. Poons', 'Partition 1', 'Mrs. Cake', 'Partition 2', 'Observer'],
    msgs: ['0>1|How far can you see?', '1>2|she reads the question', '2>3|About ten seconds', '3>4|the answer arrives', '1>4|the question arrives late'],
    walk: ['The two partitions replicate at different speeds.', 'The observer sees the answer before the question.'],
  },
  {
    kind: 'graph', id: 'multi-dc', figs: ['5-6'], title: 'One leader in each datacenter',
    nodes: ['u1|Users near 1|0,0|user', 'l1|Leader 1|0,1.4|db', 'f1|Follower|0,2.8|db', 'r|Conflict resolution|2.5,1.4|decision', 'l2|Leader 2|5,1.4|db', 'f2|Follower|5,2.8|db', 'u2|Users near 2|5,0|user'],
    edges: ['u1>l1|read and write|1', 'u2>l2|read and write|1', 'l1>f1|changes|2', 'l2>f2|changes|2', 'l1=r|changes|3', 'l2=r|changes|3'],
    groups: ['DC 1|0,1.4,0,2.8', 'DC 2|5,1.4,5,2.8'],
    walk: ['Each user writes to the nearby leader.', 'Inside the datacenter it is normal leader-based replication.', 'Leaders exchange changes, and conflicts must be resolved.'],
  },
  {
    kind: 'seq', id: 'write-conflict', figs: ['5-7'], title: 'Two leaders change the same title',
    actors: ['User 1', 'Leader 1', 'Leader 2', 'User 2'],
    msgs: ['0>1|title = B', '3>2|title = C', '1~0|ok', '2~3|ok', '1>2|change A to B', '2>1|change A to C', '--conflict on both leaders'],
    walk: ['Both users get "ok". Leader 1 cannot change A to C, because its title is already B. Leader 2 has the same problem the other way round.'],
  },
  {
    kind: 'panels', id: 'topologies', figs: ['5-8'], title: 'Three replication topologies',
    panels: [
      { title: 'Circular', lines: ['1 to 2 to 3 to 4 to 1', 'One failed node stops the flow'] },
      { title: 'Star', lines: ['1, 2 and 3 exchange with the root', 'The root is a single point of failure'] },
      { title: 'All-to-all', tone: 'good', lines: ['Everyone sends to everyone', 'Survives failures, but messages may overtake'] },
    ],
    walk: ['More connections mean more fault tolerance, and more ways to arrive in the wrong order.'],
  },
  {
    kind: 'seq', id: 'overtaking', figs: ['5-9'], title: 'The update arrives before the insert',
    actors: ['Client A', 'Leader 1', 'Leader 2', 'Leader 3', 'Client B'],
    msgs: ['0>1|insert x = 1', '1~0|ok', '1>3|insert x = 1', '4>3|x = x + 1', '3~4|ok', '3>2|update x = 2', '1>2|insert x = 1 (late)'],
    walk: ['Leader 2 gets the update of a row that it does not have yet. The insert comes later over a slow link.'],
  },
  {
    kind: 'seq', id: 'quorum-read-repair', figs: ['5-10'], title: 'Quorum write, quorum read and read repair',
    actors: ['User 1234', 'Replica 1', 'Replica 2', 'Replica 3', 'User 2345'],
    msgs: ['--replica 3 is offline', '0>1|set picture, version 7', '0>2|set picture, version 7', '1~0|ok', '2~0|ok: 2 of 3 is enough', '--replica 3 is back', '4>2|get', '4>3|get', '2~4|new value, version 7', '3~4|old value, version 6', '4>3|write version 7 back'],
    walk: ['The write succeeds with two of three replicas.', 'The reader gets versions 7 and 6, uses 7, and repairs replica 3. (In the book the reader asks all three.)'],
  },
  {
    kind: 'graph', id: 'quorum-overlap', figs: ['5-11'], title: 'n = 5, w = 3, r = 3',
    nodes: ['w|Write|2,0|user', 'a|Replica 1|0,1.5|db', 'b|Replica 2|1,1.5|db', 'c|Replica 3|2,1.5|good|In both groups. It has the newest value.', 'd|Replica 4|3,1.5|db', 'e|Replica 5|4,1.5|db', 'r|Read|2,3|user'],
    edges: ['w>a||1', 'w>b||1', 'w>c||1', 'r>c||2', 'r>d||2', 'r>e||2'],
    walk: ['The write reached replicas 1, 2 and 3.', 'The read got answers from 3, 4 and 5. Since 3 + 3 > 5, at least one node is in both groups.'],
  },
  { kind: 'widget', widget: 'quorum', id: 'quorum-try', figs: [], title: 'Try it: choose n, w and r', walk: ['Change the numbers and see when reads and writes overlap, and how many failures you survive.'] },
  {
    kind: 'graph', id: 'hinted-handoff', figs: [], title: 'Sloppy quorum and hinted handoff',
    nodes: ['c|Client|0,0.8|user', 'a|Home A|2.6,0|db', 'b|Home B (unreachable)|2.6,1.6|bad', 'n|Neighbour node|5,0.8|store|Not a home node for this key. Keeps the write with a hint for B.'],
    edges: ['c>a|write|1', 'c>n|write for B|1', 'n>b|hand back later|2'],
    walk: ['B cannot be reached, so another node takes the write for it.', 'When B is back, the neighbour passes the write on and deletes its copy.'],
  },
  {
    kind: 'seq', id: 'different-order', figs: ['5-12'], title: 'Concurrent writes in a different order on each node',
    actors: ['Client A', 'Node 1', 'Node 2', 'Node 3', 'Client B'],
    msgs: ['0>1|set X = A', '0>2|set X = A', '4>3|set X = B', '4>2|set X = B', '0>3|set X = A (late)', '--B’s write to node 1 gets lost', '1~4|get X: A', '2~4|get X: B', '3~4|get X: A'],
    walk: ['Node 1 only sees A. Node 2 sees A and then B. Node 3 sees B and then A.', 'If nodes simply overwrite, they never agree.'],
  },
  {
    kind: 'seq', id: 'cart-steps', figs: ['5-13'], title: 'Two clients fill one cart',
    actors: ['Client 1', 'Database', 'Client 2'],
    msgs: ['0>1|[milk]', '1~0|v1: [milk]', '2>1|[eggs]', '1~2|v2: [milk] and [eggs]', '0>1|[milk, flour], based on v1', '1~0|v3: [milk, flour] and [eggs]', '2>1|[eggs, milk, ham], based on v2', '1~2|v4: [milk, flour] and [eggs, milk, ham]', '0>1|[milk, flour, eggs, bacon], based on v3', '1~0|v5: [milk, flour, eggs, bacon] and [eggs, milk, ham]'],
    walk: ['Each write says which version it is based on. The server replaces values up to that version and keeps newer ones.'],
  },
  {
    kind: 'graph', id: 'cart-graph', figs: ['5-14'], title: 'Which write knew about which',
    nodes: ['z|empty|0,0.8|start', 'a|+ milk|1.6,0|svc', 'b|+ eggs|1.6,1.6|svc', 'c|+ flour|3.4,0|svc', 'd|+ ham|3.4,1.6|svc', 'e|+ bacon|5.2,0|svc'],
    edges: ['z>a||1', 'z>b||1', 'a>c|[milk]|2', 'b>d|[eggs]|2', 'a>d||2', 'c>e|[milk, flour]|3', 'b>e||3'],
    walk: ['Milk and eggs are concurrent: neither knew the other.', 'Flour builds on milk. Ham builds on milk and eggs.', 'Bacon builds on flour and eggs, and is concurrent with ham.'],
  },
];

export default diagrams;
