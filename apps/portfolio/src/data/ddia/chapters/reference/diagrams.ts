import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'mixed-up', figs: [], title: 'Terms that sound alike',
    panels: [
      { title: 'Serializable or linearizable', tone: 'info', lines: ['Serializable: transactions, as if one after another', 'Linearizable: one object, always the newest value'] },
      { title: '2PL or 2PC', tone: 'info', lines: ['2PL: locks, for isolation', '2PC: votes, so that all nodes commit together'] },
      { title: 'Replication or partitioning', tone: 'info', lines: ['Replication: the same data in several places', 'Partitioning: different data in each place'] },
    ],
    walk: ['If you can explain these three pairs, you have understood a large part of the book.'],
  },
  {
    kind: 'graph', id: 'finder', figs: [], title: 'Where should I start?',
    nodes: ['s|What do you need?|2.8,0|start', 'a|Choose a database|0,1.4|decision', 'b|More load or fewer outages|2.8,1.4|decision', 'c|Connect many systems|5.6,1.4|decision', 'x|Chapters 2, 3, 7|0,2.8|good', 'y|Chapters 1, 5, 6, 8, 9|2.8,2.8|good', 'z|Chapters 4, 10, 11, 12|5.6,2.8|good'],
    edges: ['s>a||1', 's>b||1', 's>c||1', 'a>x||2', 'b>y||2', 'c>z||2'],
    walk: ['Start with your problem and not with a product.', 'Then read the chapters for it in this order.'],
  },
];

export default diagrams;
