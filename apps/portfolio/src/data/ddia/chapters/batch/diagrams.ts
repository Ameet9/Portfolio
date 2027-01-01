import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'record-and-derived', figs: [], title: 'One original, several derived views',
    nodes: ['r|Customer database|0,1.2|db|The system of record.', 's|Search index|3.5,0|store', 'c|Cache|3.5,1.2|cache', 'w|Data warehouse|3.5,2.4|store'],
    edges: ['r>s|derive|1', 'r>c|derive|1', 'r>w|derive|1'],
    walk: ['All arrows go in one direction. Anything on the right can be thrown away and built again.'],
  },
  {
    kind: 'graph', id: 'chapter-map', figs: ['M10'], title: 'Map of chapter 10: from one machine to dataflow',
    nodes: ['u|Unix tools|0,1|svc|Single machine. GraphChi lives next door.', 'm|MapReduce workflows|2.2,1|svc|On a distributed filesystem.', 'd|Spark, Tez, Flink|4.6,1|svc|Dataflow systems.', 'g|Giraph, GraphX|4.6,2.4|svc|Repeated processing of graphs.', 'p|Hive, Impala|2.2,2.4|store|Close to MPP databases.', 'o|Indexes, recommendations|4.6,-0.4|good|What comes out.'],
    edges: ['u>m||', 'm>d||', 'm-p||', 'd-g||', 'd>o||'],
    walk: ['The island lies in the same "sea of derived data" as chapter 11. Ships go to analytics, stream processing and data integration.'],
  },
  {
    kind: 'graph', id: 'mapreduce-flow', figs: ['10-1'], title: 'Three mappers and three reducers',
    nodes: ['a|Input 1|0,0|store', 'b|Input 2|0,1.3|store', 'c|Input 3|0,2.6|store', 'x|Mapper 1|1.9,0|worker|Splits its output into three sorted files, one per reducer.', 'y|Mapper 2|1.9,1.3|worker', 'z|Mapper 3|1.9,2.6|worker', 'p|Reducer 1|4.9,0|svc|Merges the three sorted files it fetches.', 'q|Reducer 2|4.9,1.3|svc', 'r|Reducer 3|4.9,2.6|svc', 'e|Output 1|6.8,0|store', 'f|Output 2|6.8,1.3|store', 'g|Output 3|6.8,2.6|store'],
    edges: ['a>x||1', 'b>y||1', 'c>z||1', 'x>p||2', 'x>q||2', 'x>r||2', 'y>p||2', 'y>q||2', 'y>r||2', 'z>p||2', 'z>q||2', 'z>r||2', 'p>e||3', 'q>f||3', 'r>g||3'],
    walk: ['Each mapper reads one block, if possible from its own machine.', 'The shuffle: every reducer fetches its part from every mapper.', 'Each reducer merges, calls your function once per key, and writes one file.'],
  },
  {
    kind: 'schema', id: 'events-and-users', figs: ['10-2'], title: 'A log of events and a table of users',
    tables: [
      { name: 'activity_events', fields: ['user_id: 105', 'action: clicked button', 'url: text', 'time: timestamp'] },
      { name: 'users', fields: ['*user_id: int', 'email: text', 'date_of_birth: date'] },
    ],
    relations: ['Many events belong to one user (user_id)'],
    walk: ['Each event only knows the id of its user. The birth date is in the other table.'],
  },
  {
    kind: 'graph', id: 'sort-merge-join', figs: ['10-3'], title: 'Events and users meet at the reducer',
    nodes: ['a|Events|0,0|store', 'b|Users|0,2.4|store', 'm|Event mapper|1.9,0|worker|(104, /home), (173, /help), (104, /cart)', 'n|User mapper|1.9,2.4|worker|(104, born 1989), (103, born 1947)', 'p|Reducer: even ids|5,0|svc|104: born 1989, /home, /cart', 'q|Reducer: odd ids|5,2.4|svc|103: born 1947. 173: /help', 'o|/home 1989, /cart 1989|7.6,0|good'],
    edges: ['a>m||1', 'b>n||1', 'm>p|104|2', 'm>q|173|2', 'n>p|104|2', 'n>q|103|2', 'p>o||3'],
    walk: ['Both mappers use the user id as key.', 'The id decides the reducer, so everything about user 104 meets in one place.', 'The user record comes first. Then the reducer adds the birth year to each event.'],
  },
  {
    kind: 'panels', id: 'hash-joins', figs: [], title: 'Joining without sorting',
    panels: [
      { title: 'Broadcast hash join', tone: 'good', lines: ['Mapper 1: events part 1 + all users', 'Mapper 2: events part 2 + all users', 'Mapper 3: events part 3 + all users'] },
      { title: 'Partitioned hash join', tone: 'info', lines: ['Mapper 1: events part 1 + users part 1', 'Mapper 2: events part 2 + users part 2', 'Mapper 3: events part 3 + users part 3'] },
    ],
    walk: ['On the left each mapper keeps all users in memory. On the right only the matching part, but both inputs must be split in the same way.'],
  },
  {
    kind: 'graph', id: 'bulk-load', figs: [], title: 'Build files, then switch',
    nodes: ['j|Batch job|0,1|worker', 'n|New files|2.2,1|good|Immutable database files, written by the job.', 's|Read-only server|4.6,1|server', 'o|Old files|4.6,2.5|store|Kept for a while, so you can switch back.', 'a|Web application|7,1|svc'],
    edges: ['j>n|write|1', 'n>s|copy, then switch|2', 'o~s|until the switch|2', 'a=s|queries|3'],
    walk: ['The job builds complete database files.', 'The server copies them while still using the old ones, and then switches in one step.', 'The application notices nothing.'],
  },
  {
    kind: 'graph', id: 'preemption', figs: [], title: 'Important work pushes out unimportant work',
    nodes: ['m|Shared machine|2.6,0|server', 'p|Production service|0.6,1.7|good|High priority. Needs more memory now.', 'b|Batch task|4.6,1.7|bad|Low priority. Stopped.', 'n|Same task elsewhere|7.2,1.7|worker|Only this task is repeated.'],
    edges: ['p>m|needs more|1', 'm>b|stops|2', 'b~n|runs again|3'],
    walk: ['The service needs more resources.', 'The machine stops the batch task to make room.', 'The framework starts only that task again on another machine.'],
  },
  {
    kind: 'panels', id: 'dataflow-vs-mapreduce', figs: [], title: 'A chain of jobs or one dataflow',
    panels: [
      { title: 'Three MapReduce jobs', tone: 'bad', lines: ['Map, sort, reduce', 'Write to HDFS, three copies', 'Map, sort, reduce', 'Write to HDFS, three copies', 'Map, sort, reduce', 'Write the result'] },
      { title: 'One dataflow job', tone: 'good', lines: ['Read', 'Filter and prepare', 'Join, without sorting', 'Group, with sorting', 'Write the result'] },
    ],
    walk: ['On the right there are no files in between, no useless map steps, and sorting only where it helps.'],
  },
  {
    kind: 'graph', id: 'recompute', figs: [], title: 'Repairing a lost piece',
    nodes: ['i|Input on HDFS|0,1|store', 'a|Filtered|2,1|svc', 'b|Joined: lost|4,1|bad|The machine with this piece has failed.', 'c|Grouped|6,1|svc'],
    edges: ['i>a||', 'a>b|compute again|1', 'b>c|continue|2'],
    walk: ['The engine knows that the lost piece came from the filtered data by a join, so it repeats just this step.', 'If the step is deterministic, the next one can go on as if nothing had happened.'],
  },
  {
    kind: 'panels', id: 'pregel', figs: [], title: 'Shortest path from A in rounds',
    panels: [
      { title: 'Round 1', lines: ['A is 0', 'A tells B and C: 1'], tone: 'info' },
      { title: 'Round 2', lines: ['B is 1, C is 1', 'Both tell D: 2', 'A has nothing to do'], tone: 'info' },
      { title: 'Round 3', lines: ['D is 2', 'No new messages', 'Finished'], tone: 'good' },
    ],
    walk: ['Each vertex keeps its value between rounds and only reacts to messages.'],
  },
];

export default diagrams;
