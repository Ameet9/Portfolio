import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'id-requirements', q: 'Which is not a requirement in this chapter?', o: ['64-bit', 'Numeric', 'Increases by exactly 1', 'Ordered by date'], a: 2, why: 'Ids must increase with time but not by 1.' },
    { t: 'mcq', lesson: 'id-options', q: 'Why does a UUID not meet the requirements?', o: ['It collides often', 'It is 128 bits and not time-ordered', 'It needs a central server', 'It cannot be generated quickly'], a: 1, why: 'The requirement is a 64-bit, sortable, numeric id.' },
    { t: 'match', lesson: 'id-options', q: 'Match each approach with its main weakness.', pairs: [['Multi-master', 'Hard to add servers'], ['UUID', '128 bits long'], ['Ticket server', 'Single point of failure']], why: 'Each option fails a different requirement.' },
    { t: 'mcq', lesson: 'snowflake', q: 'How many sequence values fit in 12 bits?', o: ['1,024', '2,048', '4,096', '8,192'], a: 2, why: '2^12 = 4,096.' },
    { t: 'blank', lesson: 'snowflake', q: 'A 41-bit millisecond timestamp lasts about ___ years.', a: ['69', '69.7', '70'], why: '2^41 ms is about 69 years.' },
    { t: 'order', lesson: 'snowflake', q: 'Order the Snowflake sections from the highest bits to the lowest.', items: ['Sign', 'Timestamp', 'Datacenter ID', 'Machine ID', 'Sequence number'], why: 'Putting the timestamp near the top makes ids sort by time.' },
    { t: 'scenario', lesson: 'snowflake', q: 'A server’s clock jumps back 10 ms. What is the safest action?', o: ['Keep generating', 'Wait until the clock passes the last used timestamp', 'Reset the epoch', 'Change the machine id at random'], a: 1, why: 'Generating with an earlier timestamp could repeat ids.' },
  ],
  flashcards: [
    ['UUID', '128-bit identifier that can be created without coordination.'],
    ['Ticket server', 'A central database that hands out auto-increment ids.'],
    ['Snowflake', '64-bit id from sign, timestamp, datacenter, machine and sequence.'],
    ['Epoch', 'The starting moment from which time is counted.'],
    ['Sequence number', 'Counter that resets each millisecond. 12 bits, so 4,096 values.'],
    ['NTP', 'Network Time Protocol, used to synchronise clocks.'],
  ],
  revision: ['Requirements: unique, numeric, 64-bit, time-ordered, over 10,000 per second.', 'Multi-master steps by k, UUID is 128-bit, a ticket server is a single point of failure.', 'Snowflake: 1 + 41 + 5 + 5 + 12 bits.', '69 years per epoch and 4,096 ids per ms per machine.', 'Mention clock sync, bit tuning and high availability.'],
  assignments: [
    { title: 'Write a Snowflake generator', task: 'Implement it with BigInt, including sequence overflow and a clock that moves backwards. Generate a million ids on two simulated machines and check there are no duplicates.', hint: 'When the sequence passes 4,095, wait for the next millisecond.' },
  ],
  references: [
    ['Universally unique identifier', 'https://en.wikipedia.org/wiki/Universally_unique_identifier'],
    ['Ticket Servers: Distributed Unique Primary Keys on the Cheap', 'https://code.flickr.net/2010/02/08/ticket-servers-distributed-unique-primary-keys-on-the-cheap/'],
    ['Announcing Snowflake', 'https://blog.twitter.com/engineering/en_us/a/2010/announcing-snowflake.html'],
    ['Network Time Protocol', 'https://en.wikipedia.org/wiki/Network_Time_Protocol'],
  ],
};

export default practice;
