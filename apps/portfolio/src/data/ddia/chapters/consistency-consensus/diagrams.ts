import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'chapter-map', figs: ['M9'], title: 'Map of chapter 9: the lands around consensus',
    nodes: ['l|Linearizability|0,0|svc|Registers, compare-and-set, increment-and-get.', 't|Total order broadcast|2.5,0|svc|State machine replication.', 'd|Distributed transactions|5,0|svc|Two-phase commit.', 'c|Consensus|2.5,1.5|good|The mountain in the middle.', 'g|Uniqueness and locks|0,3|svc', 'm|Membership and ZooKeeper|5,3|svc|With failure detectors.', 'o|Causal order|2.5,3|store|An island of its own: weaker and cheaper. Lamport timestamps live near it.'],
    edges: ['l=c||', 't=c||', 'd=c||', 'g=c||', 'm=c||'],
    walk: ['In the book this is an island with a volcano called consensus, and wrecks of homemade algorithms in the water.', 'Causal order is a separate island, since it does not need consensus.'],
  },
  {
    kind: 'seq', id: 'football', figs: ['9-1'], title: 'Bob asks later and gets an older answer',
    actors: ['Leader', 'Follower 1', 'Follower 2', 'Alice', 'Bob'],
    msgs: ['--the referee’s final score reaches the leader', '0>1|score: 1 to 0', '3>1|who won?', '1~3|1 to 0, finished', '3>4|"We won the cup!"', '4>2|who won?', '2~4|still playing', '0>2|score: 1 to 0 (late)'],
    walk: ['Follower 2 gets the result only after Bob has asked. Bob’s question came after Alice’s answer, so this is not linearizable.'],
  },
  {
    kind: 'seq', id: 'concurrent-read', figs: ['9-2'], title: 'Reads before, during and after a write',
    actors: ['Client A', 'Client B', 'Client C'],
    msgs: ['--x is 0', '0>0|read: must be 0', '--C starts to write x = 1', '1>1|read: 0 or 1', '0>0|read: 0 or 1', '1>1|read: 0 or 1', '--C’s write is confirmed', '0>0|read: must be 1'],
    walk: ['Only reads that overlap the write may return either value.'],
  },
  {
    kind: 'seq', id: 'no-going-back', figs: ['9-3'], title: 'Once seen, the new value stays',
    actors: ['Client A', 'Client B', 'Client C'],
    msgs: ['--C starts to write x = 1', '1>1|read: 0', '0>0|read: 1', '--from now on everyone must see 1', '1>1|read: must be 1', '--C’s write is confirmed'],
    walk: ['B’s second read starts after A has seen 1. So B must see 1 too, although C is still waiting for its answer.'],
  },
  {
    kind: 'panels', id: 'operation-points', figs: ['9-4'], title: 'The order in which the database did the work',
    panels: [
      { title: 'Valid order', tone: 'good', lines: ['1. D writes 0', '2. A writes 1', '3. B reads 1', '4. C reads 1', '5. B changes 1 to 2: ok', '6. C reads 2', '7. D changes 0 to 3: error', '8. C changes 2 to 4: ok', '9. A reads 4'] },
      { title: 'Not linearizable', tone: 'bad', lines: ['10. B reads 2', 'A has already read 4', 'The line would have to go back in time'] },
    ],
    walk: ['Each operation gets one moment between its start and its end. Joined together they must always go forward.'],
  },
  {
    kind: 'graph', id: 'photo-channels', figs: ['9-5'], title: 'Two ways from the web server to the resizer',
    nodes: ['u|User|0,0.3|user', 'w|Web server|1.8,0.3|server', 'f|File storage|5,0.3|store|Copies data to its replicas, which takes time.', 'q|Message queue|1.8,2|queue', 'r|Image resizer|5,2|worker'],
    edges: ['u>w|photo|1', 'w>f|store photo|2', 'w>q|"resize it"|3', 'q>r|message|4', 'r=f|fetch, then store small copy|5'],
    walk: ['The user uploads a photo.', 'The web server stores it.', 'It sends a message to the queue.', 'The message reaches the resizer, perhaps very quickly.', 'If the storage has not finished copying, the resizer gets an old photo or none.'],
  },
  {
    kind: 'seq', id: 'quorum-race', figs: ['9-6'], title: 'A strict quorum and still an old value',
    actors: ['Writer', 'Replica 1', 'Replica 2', 'Replica 3', 'Readers'],
    msgs: ['--x is 0, n = 3, w = 3, r = 2', '0>3|x = 1', '4>3|reader A', '3~4|1', '4>2|reader A', '2~4|0: A returns the newer value, 1', '--now reader B starts', '4>1|reader B', '1~4|0', '4>2|reader B', '2~4|0: B returns 0', '0>1|x = 1 (slow)', '0>2|x = 1 (slow)'],
    walk: ['B starts after A has finished and sees an older value.'],
  },
  {
    kind: 'graph', id: 'two-datacenters', figs: ['9-7'], title: 'The link between two datacenters breaks',
    nodes: ['a|Application 1|0.6,1.1|svc', 'd|Database 1|2.3,1.1|db', 'x|Link broken|4,1.1|bad', 'e|Database 2|5.7,1.1|db', 'b|Application 2|7.4,1.1|svc', 'u|Clients|0.6,2.7|user', 'v|Clients|7.4,2.7|user'],
    edges: ['u>a||', 'v>b||', 'a>d||', 'b>e||', 'd-x||', 'x-e||'],
    groups: ['Datacenter 1|0.1,0.6,2.8,1.6', 'Datacenter 2|5.2,0.6,7.9,1.6'],
    walk: ['Clients reach their datacenter, but the databases cannot talk to each other.', 'Either one side stops (linearizable), or both go on separately (available).'],
  },
  {
    kind: 'graph', id: 'orders', figs: [], title: 'One line or a branching history',
    nodes: ['a|A|0,0.2|good', 'b|B|1.4,0.2|good', 'c|C|2.8,0.2|good', 'd|D|4.2,0.2|good', 'e|A|0,2.2|svc', 'f|B|1.6,1.6|svc', 'g|C|1.6,2.8|svc', 'h|D|3.2,2.2|svc'],
    edges: ['a>b||', 'b>c||', 'c>d||', 'e>f||', 'e>g||', 'f>h||', 'g>h||'],
    walk: ['Top: a total order. Every pair can be compared.', 'Bottom: a partial order. B and C are concurrent, and D knows both.'],
  },
  {
    kind: 'seq', id: 'lamport-flow', figs: ['9-8'], title: 'Passing the largest counter along',
    actors: ['Client A', 'Node 1', 'Node 2', 'Client B'],
    msgs: ['0>1|write, max 0', '1~0|(1, 1)', '--B writes four times at node 2: counter 4', '0>2|write, max 1', '2~0|(5, 2)', '0>1|write, max 5', '--node 1 jumps from 1 to 5, then counts on', '1~0|(6, 1)', '3>2|write, max 4', '2~3|(6, 2)'],
    walk: ['Client A carries the 5 from node 2 to node 1. So its next write gets a larger number than everything it has seen.'],
  },
  { kind: 'widget', widget: 'lamport', id: 'lamport-try', figs: [], title: 'Try it: Lamport clocks', walk: ['Create local events and send messages between the nodes, and watch how the counters jump.'] },
  {
    kind: 'graph', id: 'shared-log', figs: [], title: 'Everyone reads the same log',
    nodes: ['a|Writes from clients|0,1.1|user', 'l|Log: 1, 2, 3, 4, 5|2.3,1.1|queue|The position can serve as a fencing token.', 'x|Node 1: has 1 to 5|5,0|db', 'y|Node 2: has 1 to 4|5,1.1|db|A little behind, but never in a different order.', 'z|Node 3: has 1 to 5|5,2.2|db'],
    edges: ['a>l|append|1', 'l>x||2', 'l>y||2', 'l>z||2'],
    walk: ['All messages go into one ordered log.', 'Each node reads it in the same order. A node may be late, but never different.'],
  },
  {
    kind: 'seq', id: 'claim-name', figs: [], title: 'Two people claim the same name through a log',
    actors: ['Node 1', 'Log', 'Node 2'],
    msgs: ['0>1|claim asha for user 7', '2>1|claim asha for user 9', '1~0|1: asha to 7, 2: asha to 9', '1~2|1: asha to 7, 2: asha to 9', '--node 1: first claim is mine, success', '--node 2: first claim is not mine, give up'],
    walk: ['Both see the same order, so both come to the same result.'],
  },
  {
    kind: 'seq', id: 'two-phase-ok', figs: ['9-9'], title: 'Two-phase commit that succeeds',
    actors: ['Coordinator', 'Database 1', 'Database 2'],
    msgs: ['0>1|write data', '1~0|ok', '0>2|write data', '2~0|ok', '--phase 1', '0>1|prepare', '0>2|prepare', '1~0|yes', '2~0|yes', '--decision written to the coordinator’s log', '0>1|commit', '0>2|commit', '1~0|ok', '2~0|ok'],
    walk: ['Each database holds its locks from the first write until the commit.'],
  },
  {
    kind: 'seq', id: 'two-phase-stuck', figs: ['9-10'], title: 'The coordinator crashes at the worst moment',
    actors: ['Coordinator', 'Database 1', 'Database 2'],
    msgs: ['0>1|prepare', '0>2|prepare', '1~0|yes', '2~0|yes', '0>2|commit', '--the coordinator crashes', '2~0|ok', '--database 1 is stuck in the prepared state'],
    walk: ['Database 1 may neither commit nor abort. It has to wait for the coordinator.'],
  },
  { kind: 'widget', widget: 'two-phase', id: 'two-phase-try', figs: [], title: 'Try it: break a two-phase commit', walk: ['Choose what goes wrong and see who has to wait.'] },
  {
    kind: 'graph', id: 'locks-in-doubt', figs: [], title: 'One dead coordinator stops many',
    nodes: ['c|Coordinator, down|0,1|bad', 't|Transaction in doubt|2.3,1|decision', 'r|Locked rows|4.6,1|db', 'a|Transaction A waits|7,0|plain', 'b|Transaction B waits|7,2|plain'],
    edges: ['t~c|waits for decision|1', 't>r|holds locks|2', 'a~r|blocked|3', 'b~r|blocked|3'],
    walk: ['The prepared transaction waits for the coordinator.', 'Until then it keeps its locks.', 'Everyone else who needs these rows has to wait as well.'],
  },
  {
    kind: 'panels', id: 'two-votes', figs: [], title: 'Five nodes, two votes, one overlap',
    panels: [
      { title: 'Vote 1: elect node 1 for epoch 7', tone: 'info', lines: ['Node 1: yes', 'Node 2: yes', 'Node 3: yes', 'Nodes 4 and 5: not reached'] },
      { title: 'Vote 2: accept "x = 5"', tone: 'good', lines: ['Node 1: yes', 'Node 3: yes, it was in both votes', 'Node 4: yes', 'Nobody knows of an epoch above 7: decided'] },
    ],
    walk: ['Any two majorities of five nodes share at least one. That node would know about a newer leader.'],
  },
  {
    kind: 'graph', id: 'zookeeper', figs: [], title: 'Coordination outsourced to a few nodes',
    nodes: ['z|ZooKeeper: 3 or 5 nodes|2.6,0|svc|Majority votes happen only here.', 'a|Worker 1: leader|0,1.8|good|Holds an ephemeral node while its session lives.', 'b|Worker 2|2.6,1.8|worker', 'c|Worker 3|5.2,1.8|worker'],
    edges: ['a=z|heartbeat, lock|1', 'z>b|watch: leader changed|2', 'z>c|watch: leader changed|2'],
    walk: ['Worker 1 holds the lock and sends heartbeats.', 'If they stop, the lock disappears, and the others are told and try to take it.'],
  },
  {
    kind: 'graph', id: 'equivalent', figs: [], title: 'One problem in many disguises',
    nodes: ['c|Consensus|2.5,1.4|good', 'a|Compare-and-set|0,0|svc', 'b|Atomic commit|2.5,0|svc', 'd|Total order broadcast|5,0|svc', 'e|Locks and leases|0,2.8|svc', 'f|Membership|2.5,2.8|svc', 'g|Uniqueness|5,2.8|svc'],
    edges: ['a=c||', 'b=c||', 'd=c||', 'e=c||', 'f=c||', 'g=c||'],
    walk: ['If you can solve one of them in a fault-tolerant way, you can solve all.'],
  },
];

export default diagrams;
