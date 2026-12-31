import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'modulo-distribution', figs: ['5-1', '5-2'], title: 'Before and after server 1 goes offline',
    panels: [
      { title: 'Before: server 0', lines: ['key1', 'key3'] }, { title: 'Before: server 1', lines: ['key0', 'key4'] }, { title: 'Before: server 2', lines: ['key2', 'key6'] }, { title: 'Before: server 3', lines: ['key5', 'key7'] },
      { title: 'After: server 0', lines: ['key0 (moved)', 'key1', 'key5 (moved)', 'key7 (moved)'], tone: 'info' }, { title: 'After: server 1', lines: ['offline'], tone: 'bad' }, { title: 'After: server 2', lines: ['key2', 'key4 (moved)', 'key6'], tone: 'info' }, { title: 'After: server 3', lines: ['key3 (moved)'], tone: 'info' },
    ],
    walk: ['With 4 servers, each holds two keys.', 'With 3 servers, five of the eight keys are on a different server, although only two of them were on server 1.'],
  },
  {
    kind: 'ring', id: 'hash-space', figs: ['5-3', '5-4'], title: 'The hash space bent into a ring',
    points: ['x0 = 0|22|server', 'xn = 2^160 − 1|338|server'], arcs: ['22,338|all hash values, in order'],
    walk: ['SHA-1 values form a line from x0 (0) to xn (2^160 − 1).', 'Joining both ends turns the line into a ring.'],
  },
  {
    kind: 'ring', id: 'ring-lookup', figs: ['5-5', '5-6', '5-7'], title: 'Servers, keys and clockwise lookup',
    points: ['s0|45|server', 's1|135|server', 's2|225|server', 's3|315|server', 'k0|350|key', 'k1|105|key', 'k2|195|key', 'k3|260|key'], moves: ['k0>s0', 'k1>s1', 'k2>s2', 'k3>s3'],
    walk: ['Servers s0 to s3 are hashed onto the ring.', 'Keys k0 to k3 are hashed with the same function.', 'Each key goes clockwise to the first server.'],
  },
  {
    kind: 'ring', id: 'ring-add', figs: ['5-8'], title: 'Adding server 4 moves only key0',
    points: ['s0|45|server', 's1|135|server', 's2|225|server', 's3|315|server', 's4|20|new', 'k0|350|key', 'k1|105|key', 'k2|195|key', 'k3|260|key'], moves: ['k0>s4', 'k1>s1', 'k2>s2', 'k3>s3'],
    walk: ['Before, k0 belonged to s0.', 's4 is now the first server clockwise from k0, so k0 moves. The other keys stay.'],
  },
  {
    kind: 'ring', id: 'ring-remove', figs: ['5-9'], title: 'Removing server 1 moves only key1',
    points: ['s0|45|server', 's1|135|gone', 's2|225|server', 's3|315|server', 'k0|350|key', 'k1|105|key', 'k2|195|key', 'k3|260|key'], moves: ['k0>s0', 'k1>s2', 'k2>s2', 'k3>s3'],
    walk: ['s1 is gone.', 'k1 continues clockwise and reaches s2. Nothing else changes.'],
  },
  { kind: 'widget', widget: 'hash-ring', id: 'ring-sim', figs: [], title: 'Try it: add and remove servers', walk: ['Add or remove servers and change the number of virtual nodes. Watch how many of the 200 keys move, and how even the load is.'] },
  {
    kind: 'ring', id: 'ring-uneven-partition', figs: ['5-10'], title: 'Uneven partitions after removing s1',
    points: ['s0|45|server', 's1|135|gone', 's2|225|server', 's3|315|server'], arcs: ['45,225|s2’s partition: twice as large'],
    walk: ['With four servers each partition covers a quarter.', 'Without s1, s2 is responsible for half the ring.'],
  },
  {
    kind: 'ring', id: 'ring-uneven-keys', figs: ['5-11'], title: 'Unlucky positions overload s2',
    points: ['s0|45|server', 's1|72|server', 's2|290|server', 's3|335|server', 'k|14|key', 'k|140|key', 'k|212|key', 'k|232|key', 'k|268|key'], arcs: ['72,290|most keys belong to s2'],
    walk: ['Servers are bunched together.', 'Most keys fall in the long gap before s2. Servers 1 and 3 have none.'],
  },
  {
    kind: 'ring', id: 'virtual-nodes', figs: ['5-12'], title: 'Two servers with three virtual nodes each',
    points: ['s1_0|45|alt', 's0_0|75|server', 's1_1|135|alt', 's0_1|170|server', 's1_2|225|alt', 's0_2|315|server'],
    walk: ['Server 0 owns s0_0, s0_1 and s0_2. Server 1 owns s1_0, s1_1 and s1_2.', 'Each virtual node manages the partition before it, so both servers own several smaller ranges.'],
  },
  {
    kind: 'ring', id: 'virtual-lookup', figs: ['5-13'], title: 'Lookup with virtual nodes',
    points: ['s1_0|45|alt', 's0_0|75|server', 's1_1|135|alt', 's0_1|170|server', 's1_2|225|alt', 's0_2|315|server', 'k0|108|key'], moves: ['k0>s1_1'],
    walk: ['From k0, the first virtual node clockwise is s1_1.', 's1_1 stands for server 1, so k0 is stored there.'],
  },
  {
    kind: 'ring', id: 'affected-add', figs: ['5-14'], title: 'Range affected by adding s4',
    points: ['s0|45|server', 's1|135|server', 's2|225|server', 's3|315|server', 's4|20|new', 'k0|350|key'], arcs: ['315,20|moves to s4'], moves: ['k0>s4'],
    walk: ['Go anticlockwise from s4 to s3.', 'Keys in that range, including k0, move from s0 to s4.'],
  },
  {
    kind: 'ring', id: 'affected-remove', figs: ['5-15'], title: 'Range affected by removing s1',
    points: ['s0|45|server', 's1|135|gone', 's2|225|server', 's3|315|server', 'k1|105|key'], arcs: ['45,135|moves to s2'], moves: ['k1>s2'],
    walk: ['Go anticlockwise from s1 to s0.', 'Keys in that range, including k1, move to s2.'],
  },
];

export default diagrams;
