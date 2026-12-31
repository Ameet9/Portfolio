import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'seq', id: 'redirect-sequence', figs: ['8-2'], title: 'What happens when you open a short URL',
    actors: ['Client', 'tinyurl server', 'Amazon server'],
    msgs: ['0>1|visit short URL', '1~0|301, location: long URL', '0>2|visit long URL'],
    walk: ['The client asks the shortener, receives the long URL in the location header, and then visits it directly.'],
  },
  {
    kind: 'graph', id: 'hash-function', figs: ['8-3'], title: 'A function from long URL to short code',
    nodes: ['l|longURL|0,0|plain', 'f|hash function fx|1.8,0|decision', 's|tinyurl.com/ qtj5opu|3.8,0|good'],
    edges: ['l>f||1', 'f>s|hash|2'],
    walk: ['The long URL goes into the function.', 'The result becomes the path of the short URL.'],
  },
  {
    kind: 'schema', id: 'url-table', figs: ['8-4'], title: 'The url table',
    tables: [{ name: 'url', fields: ['*id: auto increment', 'shortURL', 'longURL'] }],
    walk: ['id is the primary key. The other two columns hold the mapping.'],
  },
  {
    kind: 'graph', id: 'hash-collision', figs: ['8-5'], title: 'Hash and collision resolution',
    nodes: ['s|Start|0,0|start', 'i|Input longURL|1.4,0|plain', 'h|Hash function|2.9,0|svc', 'u|shortURL|4.4,0|plain|The first 7 characters.', 'd|Exists in DB?|4.4,1.4|decision', 'a|longURL + predefined string|1.4,1.4|plain', 'v|Save to DB|4.4,2.8|db', 'e|End|2.9,2.8|start'],
    edges: ['s>i||1', 'i>h||1', 'h>u||2', 'u>d||3', 'd>a|yes: collision|4', 'a>i|try again|4', 'd>v|no|5', 'v>e||5'],
    walk: ['Take the long URL.', 'Hash it and keep the first 7 characters.', 'Check whether that code is already used.', 'If it is, append a predefined string and hash again.', 'If it is free, save it.'],
  },
  {
    kind: 'panels', id: 'base62-steps', figs: ['8-6'], title: 'Converting 11157',
    panels: [
      { title: '11157 ÷ 62', lines: ['= 179', 'remainder 59 → X'] },
      { title: '179 ÷ 62', lines: ['= 2', 'remainder 55 → T'] },
      { title: '2 ÷ 62', lines: ['= 0', 'remainder 2 → 2'] },
      { title: 'Read backwards', lines: ['2 T X'], tone: 'good' },
    ],
    walk: ['Divide by 62 repeatedly and note each remainder.', 'Read the remainders from last to first.'],
  },
  { kind: 'widget', widget: 'base62', id: 'base62-tool', figs: [], title: 'Try it: base 62 converter', walk: ['Enter a number to see each division. The book’s second example is 2009215674938.'] },
  {
    kind: 'graph', id: 'shorten-flow', figs: ['8-7'], title: 'URL shortening flow',
    nodes: ['a|Input longURL|0,0|plain', 'b|In the DB?|1.8,0|decision', 'c|Return shortURL|3.8,0|good', 'd|Generate new ID|1.8,1.3|svc|Uses a distributed unique id generator.', 'e|Convert to base 62|1.8,2.4|svc', 'f|Save id, shortURL, longURL|1.8,3.5|db'],
    edges: ['a>b||1', 'b>c|yes|3', 'b>d|no|4', 'd>e||5', 'e>f||6'],
    walk: ['The long URL is the input.', 'Check whether it is in the database.', 'If yes, it was shortened before. Return the stored short URL.', 'If not, create a new unique id, which becomes the primary key.', 'Convert the id to a short URL with base 62.', 'Create a row with id, shortURL and longURL.'],
  },
  {
    kind: 'graph', id: 'redirect-flow', figs: ['8-8'], title: 'URL redirecting flow',
    nodes: ['u|User|0,0|user', 'l|Load balancer|2,0|lb', 'w|Web servers|4,0|server', 'c|Cache|3.3,1.5|cache|Holds shortURL to longURL pairs.', 'b|Database|4.9,1.5|db'],
    edges: ['u>l|GET /zn9edcu|1', 'l>w||2', 'w>c|hit?|3', 'w>b|miss|4', 'l>u|redirect to long URL|5'],
    walk: ['A user clicks the short link.', 'The load balancer forwards the request to a web server.', 'If the short URL is in the cache, return the long URL immediately.', 'If not, fetch it from the database. If it is not there either, the short URL is probably invalid.', 'The long URL is returned to the user.'],
  },
];

export default diagrams;
