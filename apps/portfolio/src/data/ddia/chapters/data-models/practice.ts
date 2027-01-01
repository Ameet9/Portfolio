import type { Practice } from '../../../book/types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'relational-and-nosql', q: 'What does NoSQL describe?', o: ['One specific technology', 'A query language', 'A loose group of non-relational databases', 'Databases without queries'], a: 2, why: 'It began as a meetup hashtag and is now read as Not Only SQL.' },
    { t: 'tf', lesson: 'object-relational-mismatch', q: 'An ORM removes every difference between objects and tables.', a: false, why: 'It reduces boilerplate but cannot hide the mismatch completely.' },
    { t: 'mcq', lesson: 'many-to-many', q: 'Why is an id better than a copied city name?', o: ['Ids are shorter', 'The name is then stored and updated in one place', 'Ids are encrypted', 'Names cannot be indexed'], a: 1, why: 'An id has no meaning for people, so it never needs to change.' },
    { t: 'match', lesson: 'many-to-many', q: 'Match the model with how data is found.', pairs: [['Hierarchical', 'Walk down a tree of nested records'], ['Network (CODASYL)', 'Follow access paths by hand'], ['Relational', 'The query optimiser decides']], why: 'The relational model moved path choices into the database.' },
    { t: 'scenario', lesson: 'document-vs-relational', q: 'Each event type from ten partner systems has other fields, and partners change them without notice. What fits?', o: ['One table with 200 columns', 'Schema-on-read documents', 'A strict schema for each partner', 'A graph'], a: 1, why: 'The structure is outside your control and varies.' },
    { t: 'tf', lesson: 'document-vs-relational', q: 'Updating one field of a large document usually rewrites the whole document.', a: true, why: 'Only changes that keep the encoded size can easily be made in place.' },
    { t: 'mcq', lesson: 'declarative-queries', q: 'Which is NOT an advantage of declarative queries?', o: ['The engine can change how it runs them', 'They are easier to run in parallel', 'You control the exact order of steps', 'They are usually shorter'], a: 2, why: 'Giving up that control is what makes the other advantages possible.' },
    { t: 'blank', lesson: 'mapreduce-querying', q: 'Map and reduce must be ___ functions, without side effects.', a: ['pure'], why: 'Then they can run anywhere and be repeated.' },
    { t: 'mcq', lesson: 'property-graphs', q: 'In Cypher, what does `[:WITHIN*0..]` mean?', o: ['Exactly one WITHIN edge', 'Zero or more WITHIN edges', 'No WITHIN edge', 'Ten WITHIN edges'], a: 1, why: 'It works like * in a regular expression.' },
    { t: 'order', lesson: 'triple-stores', q: 'Put the parts of a triple in order.', items: ['Subject', 'Predicate', 'Object'], why: 'For example: Jim, likes, bananas.' },
    { t: 'match', lesson: 'datalog', q: 'Match each language with its data.', pairs: [['SQL', 'Tables'], ['Cypher', 'Property graph'], ['SPARQL', 'RDF triples']], why: 'Each model has its own query language.' },
  ],
  flashcards: [
    ['Relation', 'An unordered collection of tuples. A table in SQL.'],
    ['Polyglot persistence', 'Using several kinds of database side by side.'],
    ['Impedance mismatch', 'The gap between objects in code and tables in a database.'],
    ['Normalisation', 'Removing duplicated values by storing them in one place.'],
    ['Access path', 'The route to a record, chosen by hand in CODASYL.'],
    ['Query optimiser', 'Picks indexes, join methods and order for a declarative query.'],
    ['Schema-on-read', 'Structure is interpreted when data is read.'],
    ['Schema-on-write', 'The database checks structure when data is written.'],
    ['Shredding', 'Splitting a document-like structure into several tables.'],
    ['Declarative', 'States the result, not the steps.'],
    ['Property graph', 'Vertices and labelled edges, each with key-value properties.'],
    ['Triple', 'Subject, predicate, object.'],
    ['RDF', 'A format for publishing data as triples.'],
    ['Datalog', 'A rule-based query language. A subset of Prolog.'],
  ],
  revision: [
    'Documents suit trees. Tables suit joins. Graphs suit dense connections.',
    'Ids avoid duplicated, changeable values.',
    'Schemaless means schema-on-read.',
    'Declarative languages let the engine optimise and run in parallel.',
    'MapReduce needs pure functions.',
    'Recursive questions are short in Cypher, SPARQL and Datalog, and long in SQL.',
  ],
  assignments: [
    { title: 'One app, three models', task: 'Model a small music library (artists, albums, songs, playlists, followers) as tables, as documents and as a graph. Write the query "songs liked by people I follow" for each.', hint: 'Notice which model makes you copy data.' },
    { title: 'Recursive SQL', task: 'Create a table `places(id, name, parent_id)` with five levels. Write a recursive query that returns everything inside one place.', hint: 'Start with the place itself, then join `places.parent_id` to the rows found so far.' },
  ],
  references: [
    ['All references of this chapter, collected by the author', 'https://github.com/ept/ddia-references'],
    ['A Relational Model of Data for Large Shared Data Banks (Codd)', 'https://doi.org/10.1145/362384.362685'],
    ['Schemaless Data Structures (Martin Fowler)', 'https://martinfowler.com/articles/schemaless/'],
    ['MapReduce: Simplified Data Processing on Large Clusters', 'https://research.google/pubs/mapreduce-simplified-data-processing-on-large-clusters/'],
    ['Neo4j Cypher manual', 'https://neo4j.com/docs/cypher-manual/current/'],
    ['RDF and SPARQL at W3C', 'https://www.w3.org/RDF/'],
    ['The Programmer as Navigator (Bachman)', 'https://doi.org/10.1145/355611.362534'],
  ],
};

export default practice;
