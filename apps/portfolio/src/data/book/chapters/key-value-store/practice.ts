import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'tf', lesson: 'kv-basics', q: 'A key-value store usually inspects and indexes the contents of each value.', a: false, why: 'The value is normally treated as an opaque object.' },
    { t: 'mcq', lesson: 'cap-theorem', q: 'Which combination cannot exist in a real distributed system?', o: ['CP', 'AP', 'CA', 'All three can exist'], a: 2, why: 'Network partitions are unavoidable, so partition tolerance cannot be given up.' },
    { t: 'scenario', lesson: 'cap-theorem', q: 'A bank’s network splits. What should balance updates do?', o: ['Continue on both sides', 'Return an error until consistency is restored', 'Show yesterday’s balance', 'Delete one replica'], a: 1, why: 'Banks need very high consistency, so they choose CP.' },
    { t: 'mcq', lesson: 'partition-and-replication', q: 'With N = 3 and virtual nodes, how are replicas chosen?', o: ['The first 3 virtual nodes', 'The first 3 unique physical servers clockwise', '3 random servers', 'Always s0, s1 and s2'], a: 1, why: 'Virtual nodes of one server would not be independent copies.' },
    { t: 'mcq', lesson: 'quorum-consistency', q: 'Which setting guarantees strong consistency?', o: ['N=3, W=1, R=1', 'N=3, W=2, R=1', 'N=3, W=2, R=2', 'N=5, W=2, R=3'], a: 2, why: '2 + 2 > 3. The others have W + R ≤ N.' },
    { t: 'mcq', lesson: 'vector-clocks', q: 'Which pair is in conflict?', o: ['[A,1] and [A,2]', '[A,1][B,1] and [A,1][B,2]', '[A,2][B,1] and [A,1][B,2]', '[A,1] and [A,1][B,1]'], a: 2, why: 'Each side is ahead on one server, so neither descends from the other.' },
    { t: 'blank', lesson: 'failure-detection', q: 'When a healthy node temporarily stores data for a failed one, it is called hinted ___.', a: ['handoff', 'hand-off', 'hand off'], why: 'The data is handed back when the failed node returns.' },
    { t: 'tf', lesson: 'merkle-trees', q: 'With Merkle trees, the data to synchronise is proportional to the differences between replicas.', a: true, why: 'Matching branches are skipped.' },
    { t: 'order', lesson: 'write-and-read-paths', q: 'Order the write path.', items: ['Persist to the commit log', 'Save in the memory cache', 'Flush to an SSTable on disk'], why: 'The log comes first so that a crash loses nothing.' },
    { t: 'match', lesson: 'write-and-read-paths', q: 'Match each problem with its technique.', pairs: [['Dataset partition', 'Consistent hashing'], ['Tunable consistency', 'Quorum consensus'], ['Temporary failure', 'Hinted handoff'], ['Permanent failure', 'Merkle tree']], why: 'These come from the chapter’s summary table.' },
  ],
  flashcards: [
    ['CAP theorem', 'At most two of consistency, availability and partition tolerance.'],
    ['CP system', 'Stays consistent during a partition by giving up availability.'],
    ['AP system', 'Keeps answering during a partition, possibly with stale data.'],
    ['Quorum', 'Minimum number of replicas that must respond: W for writes, R for reads.'],
    ['Coordinator', 'Node acting as proxy between client and replicas.'],
    ['Eventual consistency', 'Given enough time, all replicas agree.'],
    ['Vector clock', '[server, version] pairs used to detect conflicts.'],
    ['Gossip protocol', 'Nodes spread heartbeat information through random peers.'],
    ['Sloppy quorum', 'Uses the first healthy W and R nodes and ignores offline ones.'],
    ['Hinted handoff', 'A stand-in node returns data once the failed node is back.'],
    ['Merkle tree', 'Tree of hashes that finds differences quickly.'],
    ['SSTable', 'Sorted-string table: a sorted file of key-value pairs.'],
    ['Bloom filter', 'Says "definitely not" or "maybe" for set membership.'],
    ['Commit log', 'Append-only file that makes writes durable.'],
  ],
  revision: [
    'Partition with consistent hashing, replicate to N unique servers.',
    'During a partition choose consistency (CP) or availability (AP).',
    'W + R > N gives strong consistency.',
    'Vector clocks detect conflicts, clients resolve them.',
    'Gossip detects failures, hinted handoff covers short ones, Merkle trees repair permanent ones.',
    'Write: commit log, memory, SSTable. Read: memory, Bloom filter, SSTable.',
  ],
  assignments: [
    { title: 'Simulate a quorum', task: 'Write three in-memory replicas with random delays. Implement put and get with W and R, and count stale reads for (1,1), (2,2) and (3,1).', hint: 'Attach a version to each value and return the newest of the R answers.' },
    { title: 'Tiny LSM store', task: 'Build a store with a commit log, a sorted in-memory map that flushes to files, and a Bloom filter per file.', hint: 'Test recovery by killing the process between writes.' },
  ],
  references: [
    ['Amazon DynamoDB', 'https://aws.amazon.com/dynamodb/'], ['memcached', 'https://memcached.org/'], ['Redis', 'https://redis.io/'],
    ['Dynamo: Amazon’s Highly Available Key-value Store', 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf'],
    ['Cassandra', 'https://cassandra.apache.org/'],
    ['Bigtable: A Distributed Storage System for Structured Data', 'https://static.googleusercontent.com/media/research.google.com/en//archive/bigtable-osdi06.pdf'],
    ['Merkle tree', 'https://en.wikipedia.org/wiki/Merkle_tree'],
    ['Cassandra architecture', 'https://cassandra.apache.org/doc/latest/architecture/'],
    ['SSTable and log-structured storage: LevelDB', 'https://www.igvita.com/2012/02/06/sstable-and-log-structured-storage-leveldb/'],
    ['Bloom filter', 'https://en.wikipedia.org/wiki/Bloom_filter'],
  ],
};

export default practice;
