import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'shortener-scope', q: '100 million writes per day is about how many per second?', o: ['116', '1,160', '11,600', '116,000'], a: 1, why: '100,000,000 ÷ 86,400 ≈ 1,160.' },
    { t: 'scenario', lesson: 'shortener-api', q: 'Marketing needs to count every click. Which redirect do you use?', o: ['301', '302', '404', '200'], a: 1, why: 'Browsers do not permanently cache a 302, so every click reaches your servers.' },
    { t: 'mcq', lesson: 'hash-and-collisions', q: 'What is the smallest length that covers 365 billion URLs with 62 characters?', o: ['5', '6', '7', '8'], a: 2, why: '62^6 is about 57 billion, and 62^7 about 3.5 trillion.' },
    { t: 'tf', lesson: 'hash-and-collisions', q: 'If a Bloom filter says a code is absent, you still need to check the database.', a: false, why: 'Bloom filters have no false negatives, so "absent" is certain.' },
    { t: 'blank', lesson: 'base-62', q: 'The number 11157 in base 62 is ___.', a: ['2TX'], why: '2 × 3844 + 55 × 62 + 59 = 11157, and 55 is T, 59 is X.' },
    { t: 'match', lesson: 'base-62', q: 'Match each property with its approach.', pairs: [['Fixed length', 'Hash + collision resolution'], ['Needs an id generator', 'Base 62 conversion']], why: 'Base 62 length grows with the id, and it relies on unique ids.' },
    { t: 'order', lesson: 'shortener-flows', q: 'Order the shortening flow for a new URL.', items: ['Receive longURL', 'Check that it is not in the DB', 'Generate a unique id', 'Convert the id to base 62', 'Save the row'], why: 'The id is created only when the URL is new.' },
    { t: 'mcq', lesson: 'shortener-flows', q: 'Where does the web server look first on a redirect?', o: ['Database', 'Cache', 'ID generator', 'CDN logs'], a: 1, why: 'Reads dominate, so the mapping is cached.' },
  ],
  flashcards: [
    ['301 redirect', 'Permanent. Cached by the browser. Less server load.'],
    ['302 redirect', 'Temporary. Every visit goes through the shortener. Good for analytics.'],
    ['Hash length', '7 characters: 62^7 ≈ 3.5 trillion codes.'],
    ['Collision', 'Two inputs produce the same hash value.'],
    ['Base 62', 'Number system with 0-9, a-z and A-Z.'],
    ['location header', 'Holds the target address of a redirect.'],
  ],
  revision: ['POST to shorten, GET to redirect.', '301 for low load, 302 for analytics.', '62 characters and length 7.', 'Hash approach: truncate, check, append, repeat.', 'Base 62: unique id, no collisions, but predictable.', 'Cache the mapping, since reads are about 10 times writes.'],
  assignments: [
    { title: 'Build a shortener', task: 'Create both endpoints with base 62 ids, a cache and click counting through a queue.', hint: 'Add a unique constraint and a test for concurrent requests.' },
    { title: 'Find the mistake', task: 'Recalculate the storage estimate in this chapter, and explain to a friend where the extra factor of ten came from.', hint: 'Check whether 365 billion already includes the 10 years.' },
  ],
  references: [['A RESTful Tutorial', 'https://www.restapitutorial.com/index.html'], ['Bloom filter', 'https://en.wikipedia.org/wiki/Bloom_filter']],
};

export default practice;
