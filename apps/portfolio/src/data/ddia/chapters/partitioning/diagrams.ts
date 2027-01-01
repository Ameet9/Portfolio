import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M6'], title: 'The partitioning atoll',
    panels: [
      { title: 'Key range partitioning', lines: ['HBase, RethinkDB'] },
      { title: 'Hash partitioning', lines: ['Voldemort, Cassandra', 'MongoDB offers both'] },
      { title: 'Secondary indexes', tone: 'info', lines: ['By document: Elasticsearch, Solr', 'By term'] },
      { title: 'Other islands', lines: ['Rebalancing', 'Request routing, with a lighthouse'] },
    ],
    walk: ['The book draws this chapter as a ring of islands: an atoll split into parts.'],
  },
  {
    kind: 'panels', id: 'partitions-with-replicas', figs: ['6-1'], title: 'Four partitions, three copies each, on four nodes',
    panels: [
      { title: 'Node 1', lines: ['Partition 1: leader', 'Partition 2: follower', 'Partition 3: follower'] },
      { title: 'Node 2', lines: ['Partition 2: follower', 'Partition 3: leader', 'Partition 4: follower'] },
      { title: 'Node 3', lines: ['Partition 1: follower', 'Partition 2: leader', 'Partition 4: follower'] },
      { title: 'Node 4', lines: ['Partition 1: follower', 'Partition 3: follower', 'Partition 4: leader'] },
    ],
    walk: ['Each node leads one partition and follows two others.', 'A write to partition 4 goes to node 4, which sends it to nodes 2 and 3.'],
  },
  {
    kind: 'panels', id: 'encyclopedia', figs: ['6-2'], title: 'An encyclopedia is partitioned by key range',
    panels: [
      { title: 'Volume 1', lines: ['A-ak to Bayes', 'Only words with A and B'] },
      { title: 'Volume 2', lines: ['Bayeu to Ceanothus'] },
      { title: 'Volumes 3 to 11', lines: ['Ceara to Truck', 'Nine more volumes'] },
      { title: 'Volume 12', tone: 'info', lines: ['Trudeau to Zywiec', 'Words with T, U, V, X, Y and Z'] },
    ],
    walk: ['The ranges differ in width, because words are not spread evenly over the alphabet.'],
  },
  {
    kind: 'graph', id: 'hash-ranges', figs: ['6-3'], title: 'Six neighbouring keys, spread by their hash',
    nodes: ['a|17:08:10 → 7372|0,0|plain', 'd|17:08:11 → 18805|0,1|plain', 'f|17:08:15 → 24510|0,2|plain', 'e|17:08:13 → 31579|0,3|plain', 'b|17:08:12 → 50537|0,4|plain', 'c|17:08:14 → 62253|0,5|plain', 'p0|p0: 0 to 8191|4,0|db', 'p2|p2: 16384 to 24575|4,1.5|db', 'p3|p3: 24576 to 32767|4,3|db', 'p6|p6: 49152 to 57343|4,4|db', 'p7|p7: 57344 to 65535|4,5|db'],
    edges: ['a>p0||1', 'd>p2||1', 'f>p2||1', 'e>p3||1', 'b>p6||1', 'c>p7||1'],
    walk: ['The keys are one second apart, but their hashes are far apart. The hash here is the first two bytes of MD5, and there are eight partitions.'],
  },
  {
    kind: 'graph', id: 'split-hot-key', figs: [], title: 'Splitting one hot key',
    nodes: ['w|Many writes to "star"|0,1|user', 'a|star_00|2.4,0|db', 'b|star_01|2.4,1|db', 'c|… star_99|2.4,2|db', 'r|Read: combine all|4.8,1|worker'],
    edges: ['w>a|random suffix|1', 'w>b||1', 'w>c||1', 'a>r||2', 'b>r||2', 'c>r||2'],
    walk: ['Each write picks one of 100 keys, which live on different partitions.', 'A read has to fetch all 100 and add them up.'],
  },
  {
    kind: 'graph', id: 'local-index', figs: ['6-4'], title: 'Index partitioned by document (local)',
    nodes: ['u|"I want a red car"|2,0|user', 'i0|Index: red → 191, 306|0.4,1.4|cache|Also black → 214, and makes Dodge, Ford, Honda.', 'i1|Index: red → 768|3.6,1.4|cache|Also silver → 515, 893, and makes Audi, Ford, Volvo.', 'd0|Cars 191, 214, 306|0.4,2.8|db|191 red Honda, 214 black Dodge, 306 red Ford.', 'd1|Cars 515, 768, 893|3.6,2.8|db|515 silver Ford, 768 red Volvo, 893 silver Audi.'],
    edges: ['u>i0|ask|1', 'u>i1|ask|1', 'i0>d0||2', 'i1>d1||2'],
    groups: ['Partition 0|0.4,1.4,0.4,2.8', 'Partition 1|3.6,1.4,3.6,2.8'],
    walk: ['Each partition indexes only its own cars. The query must go to all of them.', 'The results 191, 306 and 768 are combined.'],
  },
  {
    kind: 'graph', id: 'global-index', figs: ['6-5'], title: 'Index partitioned by term (global)',
    nodes: ['u|"I want a red car"|1.8,0|user', 'i0|Index a to r: red → 191, 306, 768|0.4,1.4|cache|Colours a to r and makes a to f.', 'i1|Index s to z: silver → 515, 893|3.6,1.4|cache|Colours s to z and makes h to z.', 'd0|Cars 191, 214, 306|0.4,2.8|db', 'd1|Cars 515, 768, 893|3.6,2.8|db'],
    edges: ['u>i0|ask one partition|1', 'd1~i0|768 is red, 893 is an Audi|2', 'd1~i1|silver, Volvo|2', 'd0~i0|red, black, Dodge|2'],
    groups: ['Partition 0|0.4,1.4,0.4,2.8', 'Partition 1|3.6,1.4,3.6,2.8'],
    walk: ['All red cars are in one index entry, so a read needs one partition.', 'The price: writing one car may change index entries on several partitions.'],
  },
  { kind: 'widget', widget: 'rebalance', id: 'rebalance-try', figs: [], title: 'Try it: add a node', walk: ['Compare how many keys move with hash mod N and with a fixed number of partitions.'] },
  {
    kind: 'panels', id: 'fixed-partitions', figs: ['6-6'], title: 'Twenty partitions: from four nodes to five',
    panels: [
      { title: 'Before', lines: ['Node 0: p0, p4, p8, p12, p16', 'Node 1: p1, p5, p9, p13, p17', 'Node 2: p2, p6, p10, p14, p18', 'Node 3: p3, p7, p11, p15, p19'] },
      { title: 'After', tone: 'good', lines: ['Node 0: p0, p8, p12, p16', 'Node 1: p1, p5, p13, p17', 'Node 2: p2, p6, p10, p18', 'Node 3: p3, p7, p11, p15', 'Node 4: p4, p9, p14, p19'] },
    ],
    walk: ['The new node takes one partition from each old node. The other sixteen stay where they are.'],
  },
  {
    kind: 'panels', id: 'routing-options', figs: ['6-7'], title: 'Three ways to find "foo" on node 2',
    panels: [
      { title: '1. Ask any node', lines: ['Client asks node 0', 'Node 0 knows: node 2 has it', 'Node 0 forwards the request'] },
      { title: '2. Routing tier', tone: 'info', lines: ['Client asks the router', 'The router knows the map', 'The router calls node 2'] },
      { title: '3. Client knows', tone: 'good', lines: ['The client has the map', 'It calls node 2 directly'] },
    ],
    walk: ['The difference is who knows the map: the nodes, the router or the client.'],
  },
  {
    kind: 'graph', id: 'zookeeper', figs: ['6-8'], title: 'ZooKeeper keeps the map',
    nodes: ['c|Client: get "Danube"|0,0|user', 'r|Routing tier|2.2,0|lb', 'z|ZooKeeper|4.6,0|store|A-ak to Bayes: partition 0, node 0, 10.20.30.100. Ceara to Deluc: partition 2, node 2, 10.20.30.102. And so on for 12 partitions.', 'n0|Node 0|1,1.8|db', 'n1|Node 1|2.8,1.8|db', 'n2|Node 2|4.6,1.8|db|Has the range Ceara to Deluc, so it has "Danube".'],
    edges: ['z~r|map and changes|1', 'c>r|request|2', 'r>n2|forward|3', 'n2~z|register|1'],
    walk: ['Nodes register in ZooKeeper, and the router is told about every change.', 'A client asks the router.', '"Danube" lies in the range Ceara to Deluc, which is partition 2 on node 2.'],
  },
];

export default diagrams;
