import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'feed-scope', q: 'Which sort order does the interviewer choose?', o: ['By relevance', 'Reverse chronological', 'Alphabetical', 'By likes'], a: 1, why: 'It keeps the design simple.' },
    { t: 'mcq', lesson: 'feed-high-level', q: 'Which service adds a new post to friends’ feeds?', o: ['Post service', 'Fanout service', 'Notification service', 'News feed service'], a: 1, why: 'The post service only stores the post.' },
    { t: 'match', lesson: 'fanout', q: 'Match each model with its weakness.', pairs: [['Fanout on write', 'Hotkey problem'], ['Fanout on read', 'Slow feed loading']], why: 'The hybrid avoids both.' },
    { t: 'scenario', lesson: 'fanout', q: 'A singer with 40 million followers posts. What does the hybrid do?', o: ['Push to all 40 million', 'Let followers pull the post on demand', 'Reject the post', 'Store the post only in the CDN'], a: 1, why: 'Pushing would overload the system.' },
    { t: 'order', lesson: 'fanout', q: 'Order the fanout steps.', items: ['Get friend ids from the graph DB', 'Get friends’ data and filter', 'Send to the message queue', 'Workers take the data', 'Store in the news feed cache'], why: 'This is the numbered flow of the fanout service.' },
    { t: 'tf', lesson: 'fanout', q: 'The news feed cache stores complete posts and users.', a: false, why: 'Only ids are stored, to save memory.' },
    { t: 'blank', lesson: 'feed-retrieval', q: 'Filling ids with full user and post objects is called ___ the feed.', a: ['hydrating', 'hydration', 'hydrate'], why: 'The result is the fully hydrated feed.' },
    { t: 'mcq', lesson: 'feed-retrieval', q: 'Which is not one of the five cache layers?', o: ['Content', 'Counters', 'Social Graph', 'DNS'], a: 3, why: 'The layers are news feed, content, social graph, action and counters.' },
  ],
  flashcards: [
    ['Fanout', 'Delivering a post to all friends.'], ['Fanout on write', 'Push: feeds are computed when posting.'], ['Fanout on read', 'Pull: feeds are computed when reading.'], ['Hotkey problem', 'One user has so many friends that updating all feeds is slow.'],
    ['Graph database', 'Stores and queries relationships such as friends.'], ['Hydration', 'Replacing ids with full objects.'], ['News feed cache', '<post_id, user_id> pairs with a size limit.'], ['Hot cache', 'Holds popular content.'],
  ],
  revision: ['Publishing: post service, fanout service, notification service.', 'Push for most users, pull for celebrities.', 'Feed cache holds ids only.', 'Reading: ids, hydrate from user and post caches, media from CDN.', 'Layers: news feed, content, social graph, action, counters.'],
  assignments: [
    { title: 'Compare push and pull', task: 'Generate 10,000 users with random friends. Implement both models in memory and measure the time to post and to read for a normal user and a celebrity.', hint: 'Give one user 9,000 followers.' },
  ],
  references: [['How News Feed Works', 'https://www.facebook.com/help/327131014036297/'], ['Friend of Friend recommendations with Neo4j and SQL Server', 'http://geekswithblogs.net/brendonpage/archive/2015/10/26/friend-of-friend-recommendations-with-neo4j.aspx']],
};

export default practice;
