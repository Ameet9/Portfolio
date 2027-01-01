import type { Diagram } from '../../types';

const trieNodes = (words: Record<string, string>) => [
  'r|root|3,0|start|The empty string.', 't|t|1.8,1|plain', 'w|w|4.6,1|plain', 'tr|tr|1,2|plain', 'to|to|2.8,2|plain', 'wi|wi|4.6,2|plain',
  'tre|tre|0,3|plain', 'tru|tru|1,3|plain', `try|${words.try}|2,3|good|A complete query.`, `toy|${words.toy}|3,3|good|A complete query.`, 'wis|wis|4.2,3|plain', `win|${words.win}|5.3,3|good|A complete query.`,
  `tree|${words.tree}|0,4|good|A complete query.`, `true|${words.true}|1,4|good|A complete query.`, `wish|${words.wish}|4.2,4|good|A complete query.`,
];
const trieEdges = ['r>t||', 'r>w||', 't>tr||', 't>to||', 'tr>tre||', 'tr>tru||', 'tr>try||', 'tre>tree||', 'tru>true||', 'to>toy||', 'w>wi||', 'wi>wis||', 'wi>win||', 'wis>wish||'];

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'google-example', figs: ['13-1'], title: 'Typing "dinner" in Google',
    panels: [
      { title: 'You type', lines: ['dinner'] },
      { title: 'Suggestions', tone: 'good', lines: ['dinner ideas', 'dinner recipes', 'dinner near me', 'dinner', 'dinnerly', 'dinner in spanish', 'dinner nearby', 'dinner tonight', 'dinner rolls', 'dinnerware sets'] },
    ],
    walk: ['Every suggestion starts with the typed text.'],
  },
  {
    kind: 'panels', id: 'frequency-steps', figs: ['13-2'], title: 'The frequency table after each search',
    panels: [
      { title: 'Start', lines: ['empty'] },
      { title: 'Search: twitch', lines: ['twitch 1'] },
      { title: 'Search: twitter', lines: ['twitch 1', 'twitter 1'] },
      { title: 'Search: twitter', lines: ['twitch 1', 'twitter 2'] },
      { title: 'Search: twillo', lines: ['twitch 1', 'twitter 2', 'twillo 1'], tone: 'good' },
    ],
    walk: ['A new query is added with 1. A known query goes up by 1.'],
  },
  {
    kind: 'panels', id: 'tw-suggestions', figs: ['13-3'], title: 'Suggestions for "tw"',
    panels: [{ title: 'tw', tone: 'good', lines: ['twitter (35)', 'twitch (29)', 'twilight (25)', 'twin peak (21)', 'twitch prime (18)'] }],
    walk: ['The five queries with the highest frequency that begin with "tw".'],
  },
  {
    kind: 'graph', id: 'trie-basic', figs: ['13-5', '13-6'], title: 'Trie with six queries and their frequencies',
    nodes: trieNodes({ try: 'try: 29', toy: 'toy: 14', win: 'win: 50', tree: 'tree: 10', true: 'true: 35', wish: 'wish: 25' }),
    edges: trieEdges,
    walk: ['Green nodes are complete queries with their frequency. The others are prefixes on the way.'],
  },
  {
    kind: 'graph', id: 'trie-search', figs: ['13-7'], title: 'Finding the top 2 for the prefix "be"',
    nodes: ['r|root|2.6,0|start', 'b|b|1.6,1|svc', 'w|w|4.6,1|plain', 'be|be|1,2|svc|The prefix node.', 'bu|bu|3.1,2|plain', 'wi|wi|4.6,2|plain', 'bee|bee: 20|0,3|good', 'bes|bes|1,3|plain', 'bet|bet: 29|2,3|good', 'buy|buy: 14|3.1,3|plain', 'wis|wis|4.2,3|plain', 'win|win: 50|5.3,3|plain', 'beer|beer: 10|0,4|good', 'best|best: 35|1,4|good', 'wish|wish: 25|4.2,4|plain', 'top|Top 2: best 35, bet 29|1,5.2|good'],
    edges: ['r>b||1', 'b>be||1', 'r>w||', 'b>bu||', 'bu>buy||', 'w>wi||', 'wi>wis||', 'wi>win||', 'wis>wish||', 'be>bee||2', 'be>bes||2', 'be>bet||2', 'bee>beer||2', 'bes>best||2', 'best>top|sort|3'],
    walk: ['Walk from the root to the prefix node "be".', 'Traverse its subtree to collect the valid queries: bee 20, beer 10, best 35 and bet 29.', 'Sort them and take the best two: best and bet.'],
  },
  {
    kind: 'graph', id: 'trie-cached', figs: ['13-8'], title: 'Top queries stored at every node',
    nodes: ['r|root|2.4,0|start', 'b|b|1.6,1|svc|Top 5: best 35, bet 29, bee 20, be 15, buy 14', 'w|w|4.4,1|svc|Top 5: win 11', 'be|be: 15|1,2|good|Top 5: best 35, bet 29, bee 20, be 15, beer 10', 'bu|bu|3.1,2|svc|Top 5: buy 14', 'wi|wi|4.4,2|svc|Top 5: win 11', 'bee|bee: 20|0,3|good|Top 5: bee 20, beer 10', 'bes|bes|1,3|svc|Top 5: best 35', 'bet|bet: 29|2,3|good', 'buy|buy: 14|3.1,3|good', 'win|win: 11|4.4,3|good', 'beer|beer: 10|0,4|good', 'best|best: 35|1,4|good'],
    edges: ['r>b||', 'r>w||', 'b>be||', 'b>bu||', 'bu>buy||', 'w>wi||', 'wi>win||', 'be>bee||', 'be>bes||', 'be>bet||', 'bee>beer||', 'bes>best||'],
    walk: ['Select a node to see its stored list. For "be" the answer is ready: best, bet, bee, be, beer.'],
  },
  { kind: 'widget', widget: 'trie', id: 'trie-tool', figs: [], title: 'Try it: search a trie', walk: ['Type a prefix to see the path and the top five. Add your own words with a frequency.'] },
  {
    kind: 'graph', id: 'gathering-pipeline', figs: ['13-9'], title: 'Data gathering pipeline',
    nodes: ['l|Analytics logs|0,1.4|store|Append-only raw data.', 'a|Aggregators|1.5,1.4|worker', 'd|Aggregated data|3,1.4|db', 'w|Workers|4.5,1.4|worker|Build the trie at regular intervals.', 't|Trie DB|6.2,1.4|db', 'c|Trie Cache|6.2,0|cache'],
    edges: ['l>a||1', 'a>d||2', 'd>w||3', 'w>t|update weekly|4', 't>c|weekly snapshot|5'],
    walk: ['Raw searches are read from the logs.', 'Aggregators sum them per week.', 'Workers read the weekly totals.', 'They build a new trie and store it.', 'The cache takes a weekly snapshot.'],
  },
  {
    kind: 'graph', id: 'trie-hash-table', figs: ['13-10'], title: 'Trie nodes as key-value pairs',
    nodes: ['b|b|0.6,0|plain', 'be|be: 15|0.6,1|good', 'bee|bee: 20|0,2|good', 'bes|bes|1.2,2|plain', 'beer|beer: 10|0,3|good', 'best|best: 35|1.2,3|good', 'k1|key b|3.8,0|db|be 15, bee 20, beer 10, best 35', 'k2|key be|3.8,0.8|db|be 15, bee 20, beer 10, best 35', 'k3|key bee|3.8,1.6|db|bee 20, beer 10', 'k4|key bes|3.8,2.4|db|best 35', 'k5|key beer|3.8,3.2|db|beer 10', 'k6|key best|3.8,4|db|best 35'],
    edges: ['b>be||', 'be>bee||', 'be>bes||', 'bee>beer||', 'bes>best||', 'b~k1||1', 'be~k2||1', 'bee~k3||1', 'bes~k4||1', 'beer~k5||1', 'best~k6||1'],
    walk: ['Each node becomes one entry. The key is the prefix and the value is the node’s list. Select a key to see its value.'],
  },
  {
    kind: 'graph', id: 'query-service', figs: ['13-11'], title: 'Improved query service',
    nodes: ['u|User|0,0|user', 'l|Load balancer|1.7,0|lb', 'a|API servers|3.4,0|server', 'c|Trie Cache|3.4,1.4|cache', 'd|Trie DB|5.4,1.4|db'],
    edges: ['u>l||1', 'l>a||2', 'a>c||3', 'c>d|on a miss|4'],
    walk: ['The query goes to the load balancer.', 'The load balancer picks an API server.', 'The server reads the Trie Cache and builds the suggestions.', 'If the data is not in the cache, it is loaded from the Trie DB into the cache.'],
  },
  {
    kind: 'panels', id: 'cache-header', figs: ['13-12'], title: 'Google’s response header for a suggestion request',
    panels: [
      { title: 'Request', lines: ['GET www.google.com/complete/search', 'status 200, HTTP/2'] },
      { title: 'The line that matters', tone: 'good', lines: ['cache-control: private, max-age=3600'] },
      { title: 'Other headers', lines: ['content-type: application/json', 'content-encoding: br', 'expires: the same moment as date'] },
    ],
    walk: ['The browser may reuse the answer for 3,600 seconds.'],
  },
  {
    kind: 'graph', id: 'trie-update', figs: ['13-13'], title: 'Updating "beer" from 10 to 30',
    nodes: ['r|root|1.2,0|start', 'b|b|1.2,1|bad|Before: best 35, bee 20, be 15, beer 10. After: best 35, beer 30, bee 20, be 15.', 'be|be: 15|1.2,2|bad|Before: best 35, bee 20, be 15, beer 10. After: best 35, beer 30, bee 20, be 15.', 'bee|bee: 20|0.4,3|bad|Before: bee 20, beer 10. After: beer 30, bee 20.', 'bes|bes|2.2,3|plain|Not affected: best 35.', 'beer|beer: 10 → 30|0.4,4|good', 'best|best: 35|2.2,4|plain'],
    edges: ['r>b||', 'b>be||', 'be>bee||', 'be>bes||', 'bee>beer||', 'bes>best||', 'beer~bee|update|1', 'bee~be|update|2', 'be~b|update|3'],
    walk: ['The value of beer changes to 30, so the list at bee changes.', 'Then the list at be changes.', 'Then the list at b. Every ancestor is affected, which makes updates slow.'],
  },
  {
    kind: 'graph', id: 'filter-layer', figs: ['13-14'], title: 'Filter layer',
    nodes: ['a|API servers|0,0|server', 'f|Filter layer|2,0|decision|Removes unwanted suggestions by rules.', 'c|Trie Cache|4,0|cache'],
    edges: ['a>f|prefix|1', 'f>c||1', 'c~f|suggestions|2', 'f~a|clean list|3'],
    walk: ['The request passes through the filter to the cache.', 'The cache returns its top queries.', 'The filter removes unwanted ones before they reach the user.'],
  },
  {
    kind: 'graph', id: 'shard-map', figs: ['13-15'], title: 'Shard map manager',
    nodes: ['w|Web servers|0,1|server', 'm|Shard map manager|2.6,0|svc|Knows which shard stores which prefixes.', 's|Shards|2.6,2|db|For example one shard for s and one for u to z.'],
    edges: ['w>m|which shard?|1', 'w>s|get data from the shard|2'],
    walk: ['The web server asks which shard holds the prefix.', 'It reads the data from that shard.'],
  },
];

export default diagrams;
