import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'rehashing-problem', q: 'hash(key) = 26143584. Which server holds it with `hash % 4`?', o: ['0', '1', '2', '3'], a: 0, why: '26143584 is divisible by 4.' },
    { t: 'tf', lesson: 'rehashing-problem', q: 'With `hash % N`, losing one server only affects the keys stored on it.', a: false, why: 'N changes, so most keys map to a different server.' },
    { t: 'mcq', lesson: 'hash-ring', q: 'About how many keys move with consistent hashing when the table is resized?', o: ['All of them', 'k/n', 'k × n', 'None'], a: 1, why: 'On average only k/n keys move, for k keys and n slots.' },
    { t: 'order', lesson: 'hash-ring', q: 'Order the steps of a lookup.', items: ['Hash the key', 'Find its position on the ring', 'Move clockwise', 'Use the first server found'], why: 'No modulo is needed at any point.' },
    { t: 'blank', lesson: 'virtual-nodes', q: 'As the number of virtual nodes grows, the standard ___ of the load gets smaller.', a: ['deviation'], why: 'More points on the ring give a more balanced distribution.' },
    { t: 'scenario', lesson: 'virtual-nodes', q: 'One new server has three times the capacity of the others. What do you do?', o: ['Hash it three times faster', 'Give it three times as many virtual nodes', 'Put it first in the list', 'Nothing can be done'], a: 1, why: 'Load is proportional to the number of virtual nodes.' },
    { t: 'mcq', lesson: 'affected-keys', q: 'Server s4 is added between s3 and s0. Which keys move?', o: ['Those between s3 and s4', 'Those between s4 and s0', 'All keys on s3', 'All keys'], a: 0, why: 'Walk anticlockwise from s4 to the previous server, s3.' },
    { t: 'match', lesson: 'affected-keys', q: 'Match the system with its type.', pairs: [['Cassandra', 'Database'], ['Discord', 'Chat application'], ['Akamai', 'CDN'], ['Maglev', 'Network load balancer']], why: 'All of them use consistent hashing.' },
  ],
  flashcards: [
    ['Rehashing problem', 'Changing N in hash % N moves most keys.'],
    ['Hash ring', 'The hash space with its two ends joined.'],
    ['Server lookup', 'From the key, go clockwise to the first server.'],
    ['Partition (ring)', 'The hash space between two neighbouring servers.'],
    ['Virtual node', 'One of several ring positions for the same server.'],
    ['k/n', 'Average number of keys that move, for k keys and n slots.'],
    ['Affected range', 'From the changed server, anticlockwise to the previous one.'],
  ],
  revision: [
    '`hash % N` breaks when N changes.',
    'Put servers and keys on the same ring and walk clockwise.',
    'Only about k/n keys move when a server joins or leaves.',
    'Virtual nodes fix uneven partitions and allow weights.',
    'Find affected keys by walking anticlockwise.',
  ],
  assignments: [
    { title: 'Code the ring', task: 'Implement a ring with virtual nodes. Insert 100,000 keys on 5 servers, add a sixth, and report the percentage moved and the load per server for 1, 10 and 200 virtual nodes.', hint: 'Expect about 17% moved. Compare with this site’s learning/system-design/consistent-hashing project.' },
  ],
  references: [
    ['Consistent hashing', 'https://en.wikipedia.org/wiki/Consistent_hashing'],
    ['Consistent Hashing, by Tom White', 'https://tom-e-white.com/2007/11/consistent-hashing.html'],
    ['Dynamo: Amazon’s Highly Available Key-value Store', 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf'],
    ['Cassandra: A Decentralized Structured Storage System', 'http://www.cs.cornell.edu/Projects/ladis2009/papers/Lakshman-ladis2009.PDF'],
    ['How Discord Scaled Elixir to 5,000,000 Concurrent Users', 'https://blog.discord.com/scaling-elixir-f9b8e1e7c29b'],
    ['CS168: Introduction and Consistent Hashing', 'http://theory.stanford.edu/~tim/s16/l/l1.pdf'],
    ['Maglev: A Fast and Reliable Software Network Load Balancer', 'https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/44824.pdf'],
  ],
};

export default practice;
