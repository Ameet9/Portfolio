import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'multi-master', figs: ['7-2'], title: 'Two masters, step of two',
    nodes: ['a|MySQL A|0,0|db|Starts at 1 and adds 2.', 'b|MySQL B|0,1.6|db|Starts at 2 and adds 2.', 'w|Web servers|3,0.8|server'],
    edges: ['a>w|1, 3, 5 …|1', 'b>w|2, 4, 6 …|1'],
    walk: ['Each database uses its own auto_increment with a step equal to the number of servers, so values never collide.'],
  },
  {
    kind: 'graph', id: 'uuid', figs: ['7-3'], title: 'Every web server has its own generator',
    nodes: ['a|Web server 1|0,0|server', 'b|Web server 2|1.5,0|server', 'c|Web server 3|3,0|server', 'd|Web server 4|4.5,0|server', 'p|ID gen|0,1.2|svc', 'q|ID gen|1.5,1.2|svc', 'r|ID gen|3,1.2|svc', 's|ID gen|4.5,1.2|svc'],
    edges: ['p>a||1', 'q>b||1', 'r>c||1', 's>d||1'],
    walk: ['Generators live inside the web servers and never talk to each other.'],
  },
  {
    kind: 'graph', id: 'ticket-server', figs: ['7-4'], title: 'One ticket server for all',
    nodes: ['a|Web server 1|0,0|server', 'b|Web server 2|1.5,0|server', 'c|Web server 3|3,0|server', 'd|Web server 4|4.5,0|server', 't|Ticket server|2.25,1.7|db|A single database with auto_increment. If it fails, nobody gets ids.'],
    edges: ['a>t|next id?|1', 'b>t||1', 'c>t||1', 'd>t|next id?|1'],
    walk: ['Every web server asks the ticket server for the next id.'],
  },
  {
    kind: 'bits', id: 'snowflake-layout', figs: ['7-5', '7-6'], title: '64-bit Snowflake layout',
    fields: ['1|sign|Always 0.', '41|timestamp|Milliseconds since the custom epoch. About 69 years.', '5|datacenter|Up to 32 data centers.', '5|machine|Up to 32 machines per data center.', '12|sequence|Up to 4,096 ids per millisecond.'],
    walk: ['Select a section to see what it holds.', 'Because the timestamp comes first, ids sort by creation time.'],
  },
  {
    kind: 'graph', id: 'snowflake-decode', figs: ['7-7'], title: 'From bits back to a date',
    nodes: ['a|41 timestamp bits|0,0|plain|00100010101001011010011011000101101011000', 'b|297616116568|1.9,0|svc|The bits as a decimal number of milliseconds.', 'c|1586451091225|3.8,0|svc|Milliseconds since 1970.', 'd|Apr 09 2020 16:51:31 UTC|5.7,0|good'],
    edges: ['a>b|to decimal|1', 'b>c|+ epoch|2', 'c>d|to UTC|3'],
    walk: ['Read the 41 bits as a decimal: 297616116568.', 'Add Twitter’s epoch, 1288834974657.', 'Convert 1586451091225 ms to a date.'],
  },
  { kind: 'widget', widget: 'snowflake', id: 'snowflake-tool', figs: [], title: 'Try it: build and decode an id', walk: ['Generate ids quickly to see the sequence number rise. Paste an id to decode it.'] },
];

export default diagrams;
