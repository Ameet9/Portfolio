import type { Practice } from '../../../book/types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'key-range', q: 'Writes use the current time as the key, partitioned by range. What happens?', o: ['Even load', 'All writes hit one partition', 'Reads fail', 'Keys collide'], a: 1, why: 'Neighbouring keys go to the same partition, so today’s partition is hot.' },
    { t: 'blank', lesson: 'key-range', q: 'A partition with much more load than the others is called a hot ___.', a: ['spot', 'spots'], why: 'It limits the whole system.' },
    { t: 'tf', lesson: 'hash-partitioning', q: 'Hash partitioning makes range queries over keys faster.', a: false, why: 'Neighbouring keys are scattered over all partitions.' },
    { t: 'scenario', lesson: 'hash-partitioning', q: 'A celebrity’s post gets a million comments a minute. What helps?', o: ['A better hash function', 'Splitting the key with a random suffix', 'Fewer partitions', 'A B-tree'], a: 1, why: 'The same key always has the same hash, so the key itself must be split.' },
    { t: 'match', lesson: 'secondary-indexes', q: 'Match the index type with its property.', pairs: [['Local index, write', 'One partition'], ['Local index, read', 'All partitions'], ['Global index, write', 'Maybe several partitions']], why: 'Each makes one side cheap and the other expensive.' },
    { t: 'mcq', lesson: 'secondary-indexes', q: 'Why are global indexes often updated asynchronously?', o: ['To save disk space', 'Otherwise a distributed transaction is needed', 'Hashes are slow', 'They are never read'], a: 1, why: 'Document and index entries live on different nodes.' },
    { t: 'mcq', lesson: 'rebalancing', q: 'What is wrong with hash mod N?', o: ['It is uneven', 'Most keys move when N changes', 'It needs sorting', 'It cannot use strings'], a: 1, why: 'The remainder changes for nearly every key.' },
    { t: 'match', lesson: 'rebalancing', q: 'Match each system with its strategy.', pairs: [['Elasticsearch', 'Fixed number of partitions'], ['HBase', 'Dynamic splitting'], ['Cassandra', 'Fixed number per node']], why: 'All three avoid moving more than needed.' },
    { t: 'scenario', lesson: 'rebalancing', q: 'A slow node is declared dead and its data is moved automatically. What is the risk?', o: ['None', 'More load and a cascading failure', 'Lost indexes', 'Wrong hashes'], a: 1, why: 'Moving data adds load to a system that is already overloaded.' },
    { t: 'mcq', lesson: 'request-routing', q: 'How does Cassandra spread changes of the cluster state?', o: ['ZooKeeper', 'DNS', 'Gossip between nodes', 'By hand'], a: 2, why: 'It avoids a separate coordination service.' },
  ],
  flashcards: [
    ['Partition (shard)', 'A part of the data that lives on one node (plus copies).'],
    ['Skew', 'Uneven distribution of data or load.'],
    ['Hot spot', 'A partition with far more load than the others.'],
    ['Key range partitioning', 'Each partition holds a continuous range of sorted keys.'],
    ['Hash partitioning', 'Each partition holds a range of hash values.'],
    ['Compound primary key', 'The first part chooses the partition, the rest sorts inside it.'],
    ['Local index', 'Each partition indexes only its own documents.'],
    ['Global index', 'One index over all data, partitioned by term.'],
    ['Scatter/gather', 'Ask all partitions and combine the results.'],
    ['Rebalancing', 'Moving partitions between nodes to share the load.'],
    ['Pre-splitting', 'Creating several partitions before data arrives.'],
    ['Routing tier', 'A load balancer that knows where partitions are.'],
    ['Gossip protocol', 'Nodes tell each other about changes.'],
    ['MPP', 'Massively parallel processing of one query on many nodes.'],
  ],
  revision: [
    'Goal: spread data and load evenly.',
    'Key range: good scans, risk of hot spots. Hash: even, no scans.',
    'Local index: cheap write. Global index: cheap read.',
    'Never hash mod N. Move whole partitions.',
    'Everyone must agree which node has which partition.',
  ],
  assignments: [
    { title: 'Measure moved keys', task: 'Hash 100,000 keys. Count how many change nodes from 10 to 11 nodes with mod N, and with 1,000 fixed partitions.', hint: 'Expect about 91% and about 9%.' },
    { title: 'Design keys for a chat app', task: 'Choose partition and sort keys for messages, members and unread counters. List the queries each supports and where a hot spot could appear.', hint: 'Think of one group with a million members.' },
  ],
  references: [
    ['All references of this chapter, collected by the author', 'https://github.com/ept/ddia-references'],
    ['Apache HBase reference guide', 'https://hbase.apache.org/book.html'],
    ['MongoDB: hashed sharding', 'https://www.mongodb.com/docs/manual/core/hashed-sharding/'],
    ['A Fast, Minimal Memory, Consistent Hash Algorithm', 'https://arxiv.org/abs/1406.2294'],
    ['Amazon DynamoDB: global secondary indexes', 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html'],
    ['Apache ZooKeeper', 'https://zookeeper.apache.org/'],
  ],
};

export default practice;
