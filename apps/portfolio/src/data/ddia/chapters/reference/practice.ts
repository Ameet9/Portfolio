import type { Practice } from '../../../book/types';

const practice: Practice = {
  quiz: [
    { t: 'match', lesson: 'glossary', q: 'Match the terms.', pairs: [['Idempotent', 'Twice has the same effect as once'], ['Deterministic', 'Same input, same output'], ['Atomic', 'All or nothing'], ['Durable', 'Will not be lost']], why: 'These four words appear in almost every chapter.' },
    { t: 'mcq', lesson: 'glossary', q: 'Which term means that nodes vote to commit together?', o: ['2PL', '2PC', 'MVCC', 'ETL'], a: 1, why: '2PL is about locks within a database.' },
    { t: 'blank', lesson: 'glossary', q: 'Two nodes that both think they are the leader: this is called ____.', a: ['split brain', 'split-brain'], why: 'Fencing and majorities protect against it.' },
    { t: 'tf', lesson: 'glossary', q: 'A cache contains all data of the underlying store.', a: false, why: 'It is usually incomplete. What is missing is read from the slower store.' },
    { t: 'match', lesson: 'glossary', q: 'OLTP or OLAP?', pairs: [['Load one customer’s cart', 'OLTP'], ['Revenue per country last year', 'OLAP']], why: 'Few records quickly, or very many added up.' },
    { t: 'scenario', lesson: 'index-guide', q: 'Customers were charged twice after a bad connection. Which chapter helps first?', o: ['3, storage', '6, partitioning', '12, the end-to-end argument', '2, data models'], a: 2, why: 'It explains request ids that go from the device to the database.' },
    { t: 'scenario', lesson: 'index-guide', q: 'Your team will use Kafka. Where do you start?', o: ['Chapter 2', 'Chapter 3', 'Chapter 7', 'Chapter 11'], a: 3, why: 'Partitioned logs are the heart of chapter 11.' },
  ],
  flashcards: [
    ['Leader', 'The replica that accepts writes.'],
    ['Follower', 'A replica that copies the leader’s changes.'],
    ['Percentile', 'The value that a given share of measurements stays below.'],
    ['System of record', 'The place where a fact is written first.'],
    ['Backpressure', 'Slowing the sender because the receiver cannot keep up.'],
    ['Shared-nothing', 'Independent nodes that are connected only by a network.'],
    ['Locality', 'Data that is used together is stored together.'],
    ['Total order', 'For any two things you can say which comes first.'],
  ],
  revision: ['2PL is about locks, 2PC about votes.', 'Serializable is about transactions, linearizable about one object.', 'Replication copies, partitioning splits.', 'Start with the problem, not with the product.'],
  assignments: [
    { title: 'Your own glossary', task: 'Choose ten terms and write one sentence for each, with an example from your own work.', hint: 'Start with the words you hesitated at.' },
  ],
  references: [
    ['All references of the book, collected by the author', 'https://github.com/ept/ddia-references'],
    ['The website of the book', 'https://dataintensive.net/'],
    ['The author’s website', 'https://martin.kleppmann.com/'],
  ],
};

export default practice;
