import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'autocomplete-scope', q: 'How many requests does typing "dinner" send?', o: ['1', '5', '6', '20'], a: 2, why: 'One for each character.' },
    { t: 'mcq', lesson: 'autocomplete-high-level', q: 'Why does the SQL solution fail at scale?', o: ['SQL has no LIMIT', 'The database becomes a bottleneck', 'It returns too few rows', 'It cannot store text'], a: 1, why: 'Each key press filters and sorts many rows.' },
    { t: 'blank', lesson: 'trie', q: 'A trie is also called a ___ tree.', a: ['prefix'], why: 'Each node represents a prefix or a word.' },
    { t: 'mcq', lesson: 'trie', q: 'What is the lookup time with a capped prefix and cached top queries?', o: ['O(1)', 'O(c)', 'O(c log c)', 'O(n)'], a: 0, why: 'Both steps take constant time.' },
    { t: 'scenario', lesson: 'trie', q: 'With tree 10, try 29, true 35 and toy 14, what are the top 2 for "tr"?', o: ['true, try', 'try, tree', 'true, toy', 'tree, true'], a: 0, why: 'toy does not start with "tr".' },
    { t: 'order', lesson: 'data-gathering', q: 'Order the pipeline.', items: ['Analytics logs', 'Aggregators', 'Aggregated data', 'Workers', 'Trie DB', 'Trie Cache'], why: 'The cache takes a weekly snapshot at the end.' },
    { t: 'match', lesson: 'data-gathering', q: 'Match how each option stores a trie.', pairs: [['Document store', 'Serialised snapshot of the trie'], ['Key-value store', 'One entry per prefix']], why: 'Both are options for the Trie DB.' },
    { t: 'tf', lesson: 'query-service', q: 'cache-control: private allows a CDN to cache the response for all users.', a: false, why: '"private" excludes shared caches.' },
    { t: 'mcq', lesson: 'trie-operations', q: 'How do you remove a harmful suggestion immediately?', o: ['Rebuild the trie', 'Filter layer', 'Restart the cache', 'Change the shard map'], a: 1, why: 'The filter acts at once. The data is cleaned later.' },
    { t: 'mcq', lesson: 'trie-operations', q: 'What is the problem with sharding by first letter?', o: ['It allows only 2 servers', 'The data is spread unevenly', 'It needs Unicode', 'It breaks caching'], a: 1, why: 'Many more words begin with c than with x.' },
  ],
  flashcards: [
    ['Trie', 'Prefix tree. Finds all words with a prefix quickly.'], ['Top k', 'The k most frequent items.'], ['Aggregator', 'Sums raw logs into counts per period.'], ['Trie Cache', 'Keeps the trie in memory. Weekly snapshot of the DB.'],
    ['Data sampling', 'Log only 1 of every N requests.'], ['Filter layer', 'Removes unwanted suggestions before they are shown.'], ['Shard map manager', 'Lookup of which data is on which shard.'], ['Debounce', 'Wait for a pause in typing before sending a request.'],
  ],
  revision: ['24,000 QPS because each character is a request.', 'Trie with a capped prefix and cached top 5: O(1).', 'Logs, aggregators, workers, Trie DB, Trie Cache, weekly.', 'AJAX, browser cache and sampling speed up queries.', 'Filter layer for deletion, shard map for balance.'],
  assignments: [
    { title: 'Build a trie', task: 'Implement insert and top 5 with cached lists. Compare it with a full scan on 100,000 words.', hint: 'Use any public word list, with random frequencies.' },
    { title: 'Add trending', task: 'Give each query a score that halves every hour. Show how a sudden event changes the top 5.', hint: 'score = old × 0.5^(hours) + new' },
  ],
  references: [
    ['The Life of a Typeahead Query (Facebook Engineering)'], ['How We Built Prefixy', 'https://medium.com/@prefixyteam/how-we-built-prefixy-a-scalable-prefix-search-service-for-powering-autocomplete-c20f98e2eff1'],
    ['Prefix Hash Tree', 'https://people.eecs.berkeley.edu/~sylvia/papers/pht.pdf'], ['MongoDB', 'https://en.wikipedia.org/wiki/MongoDB'], ['Unicode FAQ', 'https://www.unicode.org/faq/basic_q.html'],
    ['Apache Hadoop', 'https://hadoop.apache.org/'], ['Spark Streaming', 'https://spark.apache.org/streaming/'], ['Apache Storm', 'https://storm.apache.org/'], ['Apache Kafka', 'https://kafka.apache.org/documentation/'],
  ],
};

export default practice;
