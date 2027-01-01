import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M2'], title: 'The land of data models',
    panels: [
      { title: 'Relational empire', tone: 'info', lines: ['SQL: PostgreSQL, MySQL, Oracle, DB2, SQL Server', 'Query planners'] },
      { title: 'Document district', tone: 'good', lines: ['MongoDB, CouchDB, RethinkDB', 'Older relatives: IMS, XML databases', 'MapReduce queries'] },
      { title: 'Graph peaks', lines: ['Neo4j, Titan, OrientDB, Datomic', 'Cypher, SPARQL, Datalog', 'Older relative: CODASYL'] },
      { title: 'Key-value and column-family', lines: ['Redis, Riak, Voldemort, Aerospike, Berkeley DB', 'Cassandra, HBase'] },
    ],
    walk: ['The book draws the chapter as an island. These are its regions and the databases that live there.'],
  },
  {
    kind: 'graph', id: 'layers', figs: [], title: 'Each layer is expressed in the one below',
    nodes: ['a|Real world|0,0|user|People, goods, money, sensors.', 'b|Objects and APIs|1.8,0|svc|Data structures in your application.', 'c|General data model|3.6,0|db|Tables, JSON documents or a graph. This chapter.', 'd|Bytes|5.4,0|store|In memory, on disk, on the network. Chapter 3.', 'e|Hardware|7.2,0|plain|Currents, light pulses, magnetic fields.'],
    edges: ['a>b||1', 'b>c||2', 'c>d||3', 'd>e||4'],
    walk: ['Developers model the world as objects.', 'Objects are stored in a general-purpose data model.', 'The database turns the model into bytes.', 'Hardware turns bytes into physical signals.'],
  },
  {
    kind: 'schema', id: 'resume-schema', figs: ['2-1'], title: 'A résumé in relational tables',
    tables: [
      { name: 'users', fields: ['*user_id: int', 'first_name: text', 'last_name: text', 'summary: text', 'region_id: ref', 'industry_id: ref', 'photo_id: int'] },
      { name: 'regions', fields: ['*id: text', 'region_name: text'] },
      { name: 'industries', fields: ['*id: int', 'industry_name: text'] },
      { name: 'positions', fields: ['*id: int', 'user_id: ref', 'job_title: text', 'organization: text'] },
      { name: 'education', fields: ['*id: int', 'user_id: ref', 'school_name: text', 'start: year', 'end: year'] },
      { name: 'contact_info', fields: ['*id: int', 'user_id: ref', 'type: text', 'url: text'] },
    ],
    relations: ['One user has many positions, education entries and contact details (one-to-many)', 'Many users share one region and one industry (many-to-one)'],
    walk: ['Showing one profile means reading up to six tables.'],
  },
  {
    kind: 'graph', id: 'resume-tree', figs: ['2-2'], title: 'One-to-many relationships form a tree',
    nodes: ['u|user 251|3,0|user', 'n|names, summary|0.6,1.2|plain|Single values that belong directly to the user.', 'p|positions|2.2,1.2|svc', 'e|education|4.6,1.2|svc', 'a|job 1|1.1,2.5|plain|job_title, organization', 'b|job 2|2.2,2.5|plain|job_title, organization', 'c|job 3|3.3,2.5|plain|job_title, organization', 'd|edu 1|4.5,2.5|plain|school_name, start, end', 'f|edu 2|5.6,2.5|plain|school_name, start, end'],
    edges: ['u>n||1', 'u>p||1', 'u>e||1', 'p>a||2', 'p>b||2', 'p>c||2', 'e>d||2', 'e>f||2'],
    walk: ['The user is the root.', 'Each list adds branches. JSON writes exactly this shape.'],
  },
  {
    kind: 'graph', id: 'company-link', figs: ['2-3'], title: 'A company is an entity, not just a word',
    nodes: ['r|Résumé entry|0,0|plain|Co-founder and chairman, 1975 to present.', 'c|Company page|2.6,0|db|One record shared by everyone who worked there.', 'l|Logo and size|5,-0.7|plain', 'w|Website and industry|5,0.7|plain'],
    edges: ['r>c|links by id|1', 'c-l||2', 'c-w||2'],
    walk: ['The résumé stores a reference. Hovering over the name opens a card with company details.', 'Details are kept once. A new logo appears on every résumé.'],
  },
  {
    kind: 'graph', id: 'resume-many-to-many', figs: ['2-4'], title: 'Résumés with many-to-many relationships',
    nodes: ['u|User 251|0,1.4|user', 'j|Jobs|1.4,0|plain|Nested in the document of user 251.', 'e|Education|1.4,1.4|plain', 'r|Recommendation|1.4,2.8|plain|Written by another user.', 'o|Organisations|3.4,0|db|Separate entities with their own pages.', 's|Schools|3.4,1.4|db', 'k|Jobs|5.4,0|plain|Nested in the document of user 467.', 'f|Education|5.4,1.4|plain', 'v|User 467|6.8,1.4|user'],
    edges: ['u-j||1', 'u-e||1', 'u-r||1', 'v-k||1', 'v-f||1', 'j>o|reference|2', 'k>o|reference|2', 'e>s|reference|2', 'f>s|reference|2', 'r>v|author|3'],
    groups: ['Document 251|0,0,1.4,2.8', 'Document 467|5.4,0,6.8,1.4'],
    walk: ['Inside each box the data is a tree and fits one document.', 'Jobs and schools point to shared entities.', 'A recommendation points to another user. These links need joins.'],
  },
  {
    kind: 'panels', id: 'doc-vs-rel', figs: [], title: 'Main arguments',
    panels: [
      { title: 'For documents', tone: 'good', lines: ['Flexible schema', 'Better locality', 'Closer to the objects in some applications'] },
      { title: 'For tables', tone: 'info', lines: ['Joins', 'Many-to-one relationships', 'Many-to-many relationships'] },
    ],
    walk: ['Which one gives simpler code depends on the relationships in your data.'],
  },
  {
    kind: 'graph', id: 'map-reduce-flow', figs: [], title: 'Two December sightings become one total',
    nodes: ['a|25 Dec 1995: 3 sharks|0,0|plain', 'b|12 Dec 1995: 4 sharks|0,1.4|plain', 'm|map|2,0|svc', 'n|map|2,1.4|svc', 'g|Group by key|4,0.7|queue|The framework collects pairs with the same key.', 'r|reduce|5.8,0.7|svc', 'o|1995-12: 7|7.4,0.7|good'],
    edges: ['a>m||1', 'b>n||1', 'm>g|1995-12, 3|2', 'n>g|1995-12, 4|2', 'g>r|[3, 4]|3', 'r>o||4'],
    walk: ['map is called once for each document.', 'Each call emits a key and a value.', 'Values with the same key are grouped.', 'reduce adds them up: 3 + 4 = 7.'],
  },
  {
    kind: 'graph', id: 'graph-example', figs: ['2-5'], title: 'Lucy, Alain and the places in their lives',
    nodes: ['na|North America|0,0|db|type: continent', 'us|United States|0,1.1|db|type: country', 'id|Idaho|0,2.2|db|type: state, abbreviation: ID', 'eu|Europe|3.4,0|db|type: continent', 'uk|United Kingdom|2.4,1.1|db|type: country', 'en|England|2.4,2.2|db|type: country, inside another country', 'lo|London|2.4,3.3|db|type: city', 'fr|France|4.6,1.1|db|type: country', 'bo|Bourgogne|4.6,2.2|db|type: région, in English Burgundy', 'co|Côte-d’Or|4.6,3.3|db|type: département', 'be|Beaune|4.6,4.6|db|type: city', 'l|Lucy|0.9,4.6|user', 'a|Alain|2.8,4.6|user'],
    edges: ['us>na|within|3', 'id>us|within|3', 'uk>eu|within|3', 'en>uk|within|3', 'lo>en|within|3', 'fr>eu|within|3', 'bo>fr|within|3', 'co>bo|within|3', 'be>co|within|3', 'l>id|born in|1', 'a>be|born in|1', 'l=a|married|2', 'l>lo|lives in|2', 'a>lo|lives in|2'],
    walk: ['Lucy was born in Idaho, a state. Alain was born in Beaune, a city.', 'They are married and both live in London.', 'Following "within" edges leads from any place up to its continent. The number of steps differs.'],
  },
  {
    kind: 'graph', id: 'datalog-steps', figs: ['2-6'], title: 'Deriving that Idaho is in North America',
    nodes: ['a|within_rec (namerica, N. America)|0,0|good', 'b|within (usa, namerica)|0,1.5|plain|A stored fact.', 'c|within_rec (usa, N. America)|2.6,0|good', 'd|within (idaho, usa)|2.6,1.5|plain|A stored fact.', 'e|within_rec (idaho, N. America)|5.2,0|good'],
    edges: ['a>c|rule 2|2', 'b>c||2', 'c>e|rule 2|3', 'd>e||3'],
    walk: ['Rule 1 uses the name of the continent: North America is within itself.', 'Rule 2: the USA is within North America, so it gets the same name.', 'Rule 2 again: Idaho is within the USA, so it is also in North America.'],
  },
];

export default diagrams;
