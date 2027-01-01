import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M4'], title: 'The islands of encoding',
    panels: [
      { title: 'Coast of textual encodings', lines: ['JSON, XML, CSV', 'Log files, SQL dumps'] },
      { title: 'Gulf of binary encodings', tone: 'good', lines: ['Protocol Buffers, Thrift', 'Avro, Parquet'] },
      { title: 'Republic of RPC', tone: 'info', lines: ['REST, SOAP, CORBA, EJB, Finagle', 'A castle in the air: "transparent" RPC', 'Reefs: microservices and interoperability'] },
      { title: 'Storage and messages', lines: ['Bulk storage and random access', 'JDBC, document databases', 'Message passing: Akka'] },
    ],
    walk: ['The book’s map puts formats on the coast and the ways data travels inland.'],
  },
  {
    kind: 'graph', id: 'two-directions', figs: [], title: 'Compatibility in both directions',
    nodes: ['on|Old code|0,0|svc', 'nn|New code|0,1.6|svc', 'od|Old data|3,0|db', 'nd|New data|3,1.6|db'],
    edges: ['nn>od|backward: new reads old|1', 'on>nd|forward: old reads new|2'],
    walk: ['Backward compatibility is the easy one, because you know the old format.', 'Forward compatibility means that old code ignores what it does not know.'],
  },
  {
    kind: 'bits', unit: 'byte', id: 'messagepack', figs: ['4-1'], title: 'MessagePack: 66 bytes',
    fields: ['1|object, 3 fields|0x83', '9|"userName"|0xa8 = text with 8 bytes, then the name.', '7|"Martin"|0xa6 = text with 6 bytes.', '15|"favoriteNumber"|0xae = text with 14 bytes.', '3|1337|0xcd = 16-bit number, then 05 39.', '10|"interests"|0xa9 = text with 9 bytes.', '1|list, 2 items|0x92', '12|"daydreaming"|0xab = text with 11 bytes.', '8|"hacking"|0xa7 = text with 7 bytes.'],
    walk: ['Select a part to see what it holds.', 'The three field names take 34 of the 66 bytes.'],
  },
  {
    kind: 'panels', id: 'sizes', figs: [], title: 'One record, six encodings',
    panels: [
      { title: 'Without a schema', tone: 'bad', lines: ['JSON text: 81 bytes', 'MessagePack: 66 bytes'] },
      { title: 'With a schema', tone: 'good', lines: ['Thrift Binary: 59 bytes', 'Thrift Compact: 34 bytes', 'Protocol Buffers: 33 bytes', 'Avro: 32 bytes'] },
    ],
    walk: ['Most of the saving comes from leaving out the field names.'],
  },
  {
    kind: 'bits', unit: 'byte', id: 'thrift-binary', figs: ['4-2'], title: 'Thrift BinaryProtocol: 59 bytes',
    fields: ['3|type and tag 1|0b = text, 00 01 = field tag 1.', '10|"Martin"|4 bytes length, 6 bytes text.', '3|type and tag 2|0a = 64-bit number, 00 02 = tag 2.', '8|1337|Always a full 8 bytes.', '3|type and tag 3|0f = list, 00 03 = tag 3.', '5|list of 2 texts|0b = item type, then 4 bytes for the count.', '15|"daydreaming"|4 bytes length, 11 bytes text.', '11|"hacking"|4 bytes length, 7 bytes text.', '1|end|00 marks the end of the struct.'],
    walk: ['Lengths and numbers use fixed sizes, which wastes space.', 'There are no field names, only tags.'],
  },
  {
    kind: 'bits', unit: 'byte', id: 'thrift-compact', figs: ['4-3'], title: 'Thrift CompactProtocol: 34 bytes',
    fields: ['1|tag 1 + type|0x18: field 1, text.', '7|"Martin"|1 byte length, 6 bytes text.', '1|tag +1 + type|0x16: next field, 64-bit number.', '2|1337|f2 14: variable length, 7 bits per byte.', '1|tag +1 + type|0x19: next field, list.', '1|2 items, text|0x28', '12|"daydreaming"|1 byte length, 11 bytes text.', '8|"hacking"|1 byte length, 7 bytes text.', '1|end|00'],
    walk: ['Type and tag share one byte.', '1337 needs two bytes in place of eight.'],
  },
  {
    kind: 'bits', unit: 'byte', id: 'protobuf', figs: ['4-4'], title: 'Protocol Buffers: 33 bytes',
    fields: ['1|tag 1|0x0a: field 1, text.', '7|"Martin"|1 byte length, 6 bytes text.', '1|tag 2|0x10: field 2, varint.', '2|1337|b9 0a', '1|tag 3|0x1a: field 3, text.', '12|"daydreaming"|1 byte length, 11 bytes text.', '1|tag 3 again|0x1a: the repeated field.', '8|"hacking"|1 byte length, 7 bytes text.'],
    walk: ['There is no list type: tag 3 appears once for each item.'],
  },
  {
    kind: 'bits', unit: 'byte', id: 'avro-bytes', figs: ['4-5'], title: 'Avro: 32 bytes',
    fields: ['7|"Martin"|0c = length 6, then the text.', '1|union branch|02 = branch 1, a long and not null.', '2|1337|f2 14', '1|2 items follow|04', '12|"daydreaming"|16 = length 11, then the text.', '8|"hacking"|0e = length 7, then the text.', '1|end of list|00'],
    walk: ['There are no tags and no types.', 'Only the writer’s schema tells you what each value is.'],
  },
  {
    kind: 'graph', id: 'avro-resolution', figs: ['4-6'], title: 'Matching the writer’s and the reader’s schema',
    nodes: ['w1|userName: string|0,0|plain', 'w2|favoriteNumber: null, long|0,1.2|plain', 'w3|interests: list|0,2.4|plain', 'w4|photoURL: string|0,3.6|bad|The reader does not know it, so it is ignored.', 'r1|userID: long|4,0|good|Missing in the data. Filled with the default value.', 'r2|favoriteNumber: null, int|4,1.2|plain', 'r3|userName: string|4,2.4|plain', 'r4|interests: list|4,3.6|plain'],
    edges: ['w1>r3||1', 'w2>r2|convert type|1', 'w3>r4||1'],
    groups: ['Writer’s schema|0,0,0,3.6', 'Reader’s schema|4,0,4,3.6'],
    walk: ['Fields are matched by name, in any order. photoURL is skipped, and userID gets its default.'],
  },
  {
    kind: 'panels', id: 'three-flows', figs: [], title: 'Three ways data flows',
    panels: [
      { title: 'Databases', lines: ['Writer encodes, reader decodes', 'Maybe years later'] },
      { title: 'Services', tone: 'info', lines: ['Client sends a request, server answers', 'Answer expected at once'] },
      { title: 'Messages', tone: 'good', lines: ['Sender gives the message to a broker', 'Receiver takes it when ready'] },
    ],
    walk: ['In each case ask: who encodes, who decodes, and which versions are they?'],
  },
  {
    kind: 'graph', id: 'lost-field', figs: ['4-7'], title: 'Old code drops a new field',
    nodes: ['a|Record with photoURL|0,0.7|db|Written by new code. favoriteNumber is 1337.', 'b|Object in old code|2.4,0.7|svc|The class has userName, favoriteNumber and interests, but no photoURL.', 'c|Record without photoURL|4.8,0.7|bad|favoriteNumber is now 42, and photoURL is gone.'],
    edges: ['a>b|read and decode|1', 'b>c|set number to 42, write back|2'],
    walk: ['Old code reads the record into an object. There is no place for photoURL.', 'It changes the number and writes the object back. The new field is lost.'],
  },
  {
    kind: 'panels', id: 'local-vs-remote', figs: [], title: 'A function call and a network request',
    panels: [
      { title: 'Local call', tone: 'good', lines: ['Returns or throws', 'Nanoseconds, steady', 'Can pass pointers', 'Runs exactly once'] },
      { title: 'Network request', tone: 'bad', lines: ['May return nothing: timeout', 'Milliseconds to many seconds', 'Everything must be encoded', 'A retry may run it twice'] },
    ],
    walk: ['Hiding these differences leads to bugs.'],
  },
  {
    kind: 'graph', id: 'broker', figs: [], title: 'A message broker',
    nodes: ['p|Producer|0,0.8|svc', 'b|Broker: topic "orders"|2.2,0.8|queue|Stores messages until they are handled.', 'a|Email service|4.6,0|worker', 'c|Analytics|4.6,1.6|worker'],
    edges: ['p>b|publish and forget|1', 'b>a|deliver|2', 'b>c|deliver|2'],
    walk: ['The producer sends a message and goes on.', 'The broker delivers it to each subscriber, and again if one of them crashed.'],
  },
];

export default diagrams;
