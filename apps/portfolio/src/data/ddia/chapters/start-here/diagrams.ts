import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'intensive', figs: [], title: 'Where the difficulty is',
    panels: [
      { title: 'Data-intensive', tone: 'info', lines: ['Amount of data', 'Complexity of data', 'Speed of change', 'Example: a social network'] },
      { title: 'Compute-intensive', lines: ['CPU cycles are the limit', 'Hard calculations', 'Example: rendering a film'] },
    ],
    walk: ['Ask what you run out of first. That tells you which kind of application you have.'],
  },
  {
    kind: 'graph', id: 'book-parts', figs: [], title: 'The three parts of the book',
    nodes: ['a|Part I: foundations|0,0|svc|Chapters 1 to 4. True for one machine and for many.', 'b|Part II: distributed data|2,0|db|Chapters 5 to 9.', 'c|Part III: derived data|4,0|good|Chapters 10 to 12.'],
    edges: ['a>b|one to many machines|1', 'b>c|one to many systems|2'],
    walk: ['First the ideas that hold on a single machine, then what changes when data lives on many.', 'Finally, how different systems feed each other.'],
  },
];

export default diagrams;
