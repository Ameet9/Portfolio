import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  { kind: 'widget', widget: 'latency', id: 'latency-chart', figs: ['2-1'], title: 'Latency numbers, 2010 vs 2020', walk: ['Each bar is on a logarithmic scale: one grid step is ten times slower.', 'Switch year to see what improved. Sequential reads became much faster, while the trip between continents stayed at 150 ms.'] },
  { kind: 'widget', widget: 'estimator', id: 'estimator', figs: [], title: 'Try it: QPS and storage estimator', walk: ['The starting values are the book’s Twitter example. Change any of them and watch the result.'] },
];

export default diagrams;
