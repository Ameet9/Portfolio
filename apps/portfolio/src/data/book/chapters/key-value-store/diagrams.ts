import type { Diagram } from '../../types';

const ring8 = ['s0|0|server', 's1|50|server', 's2|90|server', 's3|135|server', 's4|180|server', 's5|225|server', 's6|270|server', 's7|310|server'];

const diagrams: Diagram[] = [
  { kind: 'widget', widget: 'cap', id: 'cap-explorer', figs: ['6-1'], title: 'CAP: pick two', walk: ['Select a combination to see what it keeps, what it gives up and which systems behave that way.'] },
  {
    kind: 'graph', id: 'partition', figs: ['6-2', '6-3'], title: 'Ideal cluster and network partition',
    nodes: ['a|n1|1,0|db', 'b|n2|0,1.5|db', 'c|n3|2,1.5|db', 'd|n1|4.5,0|db|Can still talk to n2.', 'e|n2|3.5,1.5|db', 'f|n3|5.5,1.5|bad|Cut off from n1 and n2.'],
    edges: ['a=b|sync|1', 'a=c|sync|1', 'b=c|sync|1', 'd=e|sync|2', 'd~f|broken|2', 'e~f|broken|2'],
    groups: ['Ideal|0,0,2,1.5', 'Partition|3.5,0,5.5,1.5'],
    walk: ['With no partition, a write to n1 reaches n2 and n3. Consistency and availability both hold.', 'n3 is cut off. Now you must choose: block writes (CP) or accept stale data (AP).'],
  },
  {
    kind: 'ring', id: 'kv-replication', figs: ['6-4', '6-5'], title: 'key0 on s1, replicated to s2 and s3',
    points: ['s0|0|server', 's1|50|new', 's2|90|new', 's3|135|new', ...ring8.slice(4), 'key0|22|key'], moves: ['key0>s1'], arcs: ['50,135|N = 3 replicas'],
    walk: ['key0 goes clockwise to s1.', 'With N = 3, the next two servers, s2 and s3, also store a copy.'],
  },
  {
    kind: 'graph', id: 'quorum-write', figs: ['6-6'], title: 'The coordinator writes to three replicas',
    nodes: ['c|Coordinator|0,1.4|svc|Proxy between the client and the replicas.', 'a|s0|3,0|db', 'b|s1|3,1.4|db', 'd|s2|3,2.8|db'],
    edges: ['c>a|put(key1, val1)|1', 'c>b|put(key1, val1)|1', 'c>d|put(key1, val1)|1', 'a~c|ACK|2', 'b~c|ACK|2', 'd~c|ACK|2'],
    walk: ['The coordinator sends the write to all N replicas.', 'It reports success as soon as W acknowledgements (ACKs) arrive.'],
  },
  { kind: 'widget', widget: 'quorum', id: 'quorum-calculator', figs: [], title: 'Try it: tune N, W and R', walk: ['Move the sliders. The check shows whether reads and writes must overlap, and how many failed nodes each can survive.'] },
  {
    kind: 'graph', id: 'write-conflict', figs: ['6-7', '6-8'], title: 'Two writes at the same time',
    nodes: ['a|Server 1|0,0|server', 'x|n1|2.8,0|db|After the write: johnSanFrancisco.', 'b|Server 2|0,1.8|server', 'y|n2|2.8,1.8|db|After the write: johnNewYork.'],
    edges: ['a>x|put name = johnSanFrancisco|2', 'x>a|get name: john|1', 'b>y|put name = johnNewYork|2', 'y>b|get name: john|1', 'x-y|replicas|3'],
    walk: ['Both servers read the same original value, john.', 'Both write a different new value at the same time.', 'The replicas now hold conflicting versions v1 and v2.'],
  },
  {
    kind: 'graph', id: 'vector-clock', figs: ['6-9'], title: 'Vector clock through five writes',
    nodes: ['a|D1 [Sx,1]|1.4,0|svc', 'b|D2 [Sx,2]|1.4,1.2|svc', 'c|D3 [Sx,2][Sy,1]|0,2.5|bad|Sibling of D4: a conflict.', 'd|D4 [Sx,2][Sz,1]|2.8,2.5|bad|Sibling of D3: a conflict.', 'e|D5 [Sx,3][Sy,1][Sz,1]|1.4,3.8|good|The client merged D3 and D4.'],
    edges: ['a>b|write on Sx|2', 'b>c|write on Sy|3', 'b>d|write on Sz|4', 'c>e|merge|5', 'd>e|merge|5'],
    walk: ['A client writes D1, handled by Sx: D1([Sx,1]).', 'Another client updates it through Sx: D2([Sx,2]). It descends from D1 and overwrites it.', 'A client updates D2 through Sy: D3([Sx,2],[Sy,1]).', 'Another client also updates D2, through Sz: D4([Sx,2],[Sz,1]).', 'A client reads D3 and D4, sees the conflict, resolves it and writes through Sx: D5([Sx,3],[Sy,1],[Sz,1]).'],
  },
  {
    kind: 'graph', id: 'all-to-all', figs: ['6-10'], title: 'All-to-all multicasting',
    nodes: ['a|s0|1.5,0|server', 'b|s1|3,1.3|server', 'c|s2|1.5,2.6|server', 'd|s3|0,1.3|server'],
    edges: ['a=b||1', 'b=c||1', 'c=d||1', 'd=a||1', 'a=c||1', 'b=d||1'],
    walk: ['Every node sends heartbeats to every other node. With 4 nodes that is 12 messages per round. With 1,000 it is about a million.'],
  },
  {
    kind: 'graph', id: 'gossip', figs: ['6-11'], title: 'Gossip: news about s2 spreads',
    nodes: ['a|s0|1.5,0|server|Notices that s2’s heartbeat counter has stopped.', 'b|s1|3.2,0.6|server', 'c|s2|0,1.2|bad|No new heartbeats.', 'd|s3|1.8,2.6|server', 'e|s4|0.2,2.6|server', 'f|s5|3.4,2|server'],
    edges: ['a>b|random node|1', 'a>d|random node|1', 'd>e|pass on|2', 'd>f|pass on|2'],
    walk: ['s0 sends heartbeats, including s2’s old counter, to random nodes.', 'Those nodes pass the information on. Once others confirm the counter is stuck, s2 is marked down.'],
  },
  {
    kind: 'graph', id: 'hinted-handoff', figs: ['6-12'], title: 'Hinted handoff: s3 stands in for s2',
    nodes: ['c|Coordinator|0,1.2|svc', 'a|s0|2.6,0|db', 'b|s1|2.6,1.2|db', 'd|s2|2.6,2.4|bad|Offline for now.', 'e|s3|0.6,3.4|good|Temporarily stores s2’s data, with a hint about the real owner.'],
    edges: ['c>a|put|1', 'c>b|put|1', 'a~c|ACK|1', 'b~c|ACK|1', 'c~d|fails|2', 'c>e|put instead|3', 'e~d|hand back later|4'],
    walk: ['s0 and s1 confirm the write.', 's2 does not answer.', 's3 handles reads and writes for s2.', 'When s2 is back, s3 returns the data.'],
  },
  {
    kind: 'panels', id: 'merkle-buckets', figs: ['6-13', '6-14', '6-15'], title: 'Buckets, key hashes and bucket hashes',
    panels: [
      { title: 'Bucket 1 (both servers)', lines: ['1 → 2343', '2 → 1456', '3 → 9865', 'bucket hash 6901'] },
      { title: 'Bucket 2 (both servers)', lines: ['5 → 2145', '6 → 7456', 'bucket hash 6773'] },
      { title: 'Bucket 3 on server 1', lines: ['7 → 9654', '8 → 1356', '9 → 4358', 'bucket hash 8601'], tone: 'bad' },
      { title: 'Bucket 3 on server 2', lines: ['7 → 9654', '8 is missing', '9 → 4358', 'bucket hash 7975'], tone: 'bad' },
      { title: 'Bucket 4 (both servers)', lines: ['10 → 3542', '11 → 8705', '12 → 3697', 'bucket hash 7812'] },
    ],
    walk: ['Step 1: split the keys into 4 buckets.', 'Step 2: hash each key.', 'Step 3: hash each bucket. Bucket 3 differs because key 8 is missing on server 2.'],
  },
  {
    kind: 'graph', id: 'merkle-tree', figs: ['6-16'], title: 'Comparing the two trees',
    nodes: ['r|5357|1.2,0|bad|Root on server 1. Server 2 has 9213.', 'a|3545|0.4,1.2|good|Same on both servers.', 'b|4603|2,1.2|bad|Server 2 has 2960.', 'c|6901|0,2.4|good', 'd|6773|0.95,2.4|good', 'e|8601|1.9,2.4|bad|Server 2 has 7975.', 'f|7812|2.85,2.4|good', 'R|9213|5.4,0|bad', 'A|3545|4.6,1.2|good', 'B|2960|6.2,1.2|bad', 'C|6901|4.2,2.4|good', 'D|6773|5.15,2.4|good', 'E|7975|6.1,2.4|bad', 'F|7812|7.05,2.4|good'],
    edges: ['r-a||', 'r>b||2', 'a-c||', 'a-d||', 'b>e||3', 'b-f||', 'R-A||', 'R>B||2', 'A-C||', 'A-D||', 'B>E||3', 'B-F||'],
    groups: ['Server 1|0,0,2.85,2.4', 'Server 2|4.2,0,7.05,2.4'],
    walk: ['The roots differ (5357 and 9213), so the data differs.', 'The left children match, so that half is skipped. The right children differ.', 'Below them, only the third bucket differs (8601 and 7975). Sync that one bucket.'],
  },
  {
    kind: 'graph', id: 'kv-architecture', figs: ['6-17'], title: 'Client, coordinator and ring',
    nodes: ['c|Client|0,1.5|user', 'k|n6 (coordinator)|1.8,1.5|svc|Any node can act as coordinator.', 'a|n0|3.6,0|db', 'b|n1|4.4,1|db', 'd|n2|4.4,2|db', 'e|n3, n4, n5, n7|3,3|server|The other nodes on the ring. They do not hold this key.'],
    edges: ['c>k|read / write|1', 'k>a||2', 'k>b||2', 'k>d||2', 'a~k||3', 'b~k||3', 'd~k||3', 'k~c|response|4'],
    walk: ['The client contacts a coordinator.', 'The coordinator forwards the request to the replicas of the key.', 'The replicas answer.', 'The coordinator returns the response.'],
  },
  {
    kind: 'panels', id: 'kv-node', figs: ['6-18'], title: 'Every node does all of these jobs',
    panels: [
      { title: 'Serving requests', lines: ['Client API', 'Storage engine'] },
      { title: 'Staying healthy', lines: ['Failure detection', 'Failure repair mechanism'] },
      { title: 'Staying in sync', lines: ['Replication', 'Conflict resolution'] },
    ],
    walk: ['Because every node has the same duties, there is no special node whose failure stops the system.'],
  },
  {
    kind: 'graph', id: 'write-path', figs: ['6-19'], title: 'Write path',
    nodes: ['c|Client|0,0|user', 'l|Commit log|1.8,1.5|store|An append-only file on disk, used for recovery.', 'm|Memory cache|3.6,0|cache', 's|SSTables|3.6,1.5|db|Sorted, immutable files on disk.'],
    edges: ['c>l|persist|1', 'c>m|write|2', 'm>s|flush|3'],
    groups: ['Disk|1.8,1.5,3.6,1.5'],
    walk: ['The write is stored in a commit log file.', 'The data is saved in the memory cache.', 'When the cache is full or reaches a threshold, it is flushed to an SSTable on disk.'],
  },
  {
    kind: 'graph', id: 'read-path-hit', figs: ['6-20'], title: 'Read path: data in memory',
    nodes: ['c|Client|0,0|user', 'm|Memory cache|2.4,0|cache'],
    edges: ['c>m|read|1', 'm~c|result|2'],
    walk: ['The node checks the memory cache.', 'The data is there and is returned at once. The disk is not touched.'],
  },
  {
    kind: 'graph', id: 'read-path-miss', figs: ['6-21'], title: 'Read path: data on disk',
    nodes: ['c|Client|0,0|user', 'm|Memory cache|4.4,0|cache', 'b|Bloom filter|4.4,1.6|svc|Says which SSTables might contain the key.', 's|SSTables|2.2,1.6|db', 'r|Result data|0,1.6|plain'],
    edges: ['c>m|read|1', 'm>b|not found|2', 'b>s|which files?|3', 's>r|matching data|4', 'r~c|return|5'],
    groups: ['Disk|0,1.6,4.4,1.6'],
    walk: ['Check whether the data is in memory. It is not.', 'Check the Bloom filter.', 'The filter shows which SSTables might contain the key.', 'The SSTables return the result.', 'The result goes back to the client.'],
  },
];

export default diagrams;
