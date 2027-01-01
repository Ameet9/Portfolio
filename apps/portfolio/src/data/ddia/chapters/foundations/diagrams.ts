import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M1'], title: 'The chapter at a glance',
    panels: [
      { title: 'Reliability', tone: 'good', lines: ['Tolerate hardware and software faults', 'Expect human error'] },
      { title: 'Scalability', tone: 'info', lines: ['Measure load and performance', 'Latency percentiles', 'Throughput'] },
      { title: 'Maintainability', lines: ['Operability', 'Simplicity', 'Evolvability'] },
    ],
    walk: ['The book opens each chapter with a drawn map. This one shows the three goals that guide everything else.'],
  },
  {
    kind: 'graph', id: 'composite-system', figs: ['1-1'], title: 'One service built from several data systems',
    nodes: ['u|Client|2,0|user', 'a|Application code|2,1.2|svc|Handles requests behind the API and decides which part to use.', 'c|In-memory cache|0,1.2|cache', 'd|Primary database|1.2,2.6|db', 's|Full-text index|3,2.6|store|Answers keyword searches.', 'q|Message queue|4.8,1.2|queue', 'w|Sync code|1.2,3.9|worker|Application code that captures changes and passes them on.', 'e|Async worker|4.8,2.6|worker', 'o|Outside world|4.8,3.9|start|For example an email to the customer.'],
    edges: ['u>a|API request|1', 'a>c|is it cached?|2', 'a>d|misses, writes|3', 'a>s|search|4', 'd>w|changes|5', 'w>c|update cache|6', 'w>s|update index|6', 'a>q|async tasks|7', 'q>e||7', 'e>o|send email|7'],
    walk: ['Clients only see the API.', 'A read first looks in the cache.', 'Cache misses and all writes go to the primary database.', 'Searches go to the full-text index.', 'Changes in the database are captured.', 'Application code uses them to update the cache and the index.', 'Slow work, such as sending email, waits in a queue.'],
  },
  {
    kind: 'graph', id: 'fault-vs-failure', figs: [], title: 'Stop a fault before it becomes a failure',
    nodes: ['h|Hardware fault|0,0|bad', 's|Software error|0,1.2|bad', 'p|Human error|0,2.4|bad', 't|Fault tolerance|2.2,1.2|svc|Redundancy, isolation, retries, rollback and monitoring.', 'g|Service keeps working|4.4,0.5|good', 'f|Failure|4.4,1.9|bad|The user no longer gets the service.'],
    edges: ['h>t||1', 's>t||1', 'p>t||1', 't>g|handled|2', 't~f|not handled|3'],
    walk: ['Faults of all three kinds will happen.', 'A fault-tolerant design absorbs them.', 'A kind of fault nobody planned for can still take the service down.'],
  },
  {
    kind: 'schema', id: 'twitter-schema', figs: ['1-2'], title: 'Relational schema for a home timeline',
    tables: [
      { name: 'users', fields: ['*id: 12', 'screen_name: jack', 'profile_image: 1234567.jpg'] },
      { name: 'follows', fields: ['*follower_id: 17055506', '*followee_id: 12'] },
      { name: 'tweets', fields: ['*id: 20', 'sender_id: 12', 'text: just setting up my twttr', 'timestamp: 1142974214'] },
    ],
    relations: ['follows.follower_id is the logged-in user', 'follows.followee_id points to users.id', 'tweets.sender_id points to users.id'],
    walk: ['Start from the logged-in user, find whom they follow, then find those people’s tweets.'],
  },
  {
    kind: 'graph', id: 'twitter-fanout', figs: ['1-3'], title: 'Delivering tweets to each follower’s timeline',
    nodes: ['u|User posts|0,1.3|user', 'a|All tweets|1.8,1.3|db|4,600 writes per second.', 'x|Timeline 1|3.8,0|cache|Ready-made list for one recipient.', 'y|Timeline 2|3.8,1.3|cache', 'z|Timeline 3|3.8,2.6|cache', 'r|Reader 1|5.6,0|user', 's|Reader 2|5.6,1.3|user', 't|Reader 3|5.6,2.6|user'],
    edges: ['u>a|4.6k/s|1', 'a>x|fan-out|2', 'a>y|345k/s|2', 'a>z|fan-out|2', 'x>r||3', 'y>s|300k/s|3', 'z>t||3'],
    walk: ['A user posts a tweet.', 'It is copied to the timeline cache of each follower: 345,000 writes per second in total, and up to 31 million for one account.', 'Followers read their prepared timelines, 300,000 times per second.'],
  },
  { kind: 'widget', widget: 'fan-out', id: 'fanout-calculator', figs: [], title: 'Try it: read-time or write-time work', walk: ['Change the numbers and compare how many operations per second each approach needs.'] },
  { kind: 'widget', widget: 'percentiles', id: 'percentile-explorer', figs: ['1-4'], title: 'Mean and percentiles of 100 requests', walk: ['Each bar is one request. Move the slider to see which share of requests is faster than the line, and compare it with the mean.'] },
  {
    kind: 'graph', id: 'parallel-calls', figs: ['1-5'], title: 'One slow backend slows the whole request',
    nodes: ['u|End user|3,0|user', 'w|Web application|3,1.1|svc|Calls all backends in parallel.', 'a|Backend 1|0,2.8|server|92 ms', 'b|Backend 2|1,2.8|server|76 ms', 'c|Backend 3|2,2.8|server|103 ms', 'd|Backend 4|3,2.8|server|143 ms', 'e|Backend 5|4,2.8|server|86 ms', 'f|Backend 6|5,2.8|bad|487 ms', 'g|Backend 7|6,2.8|server|133 ms'],
    edges: ['u>w||1', 'w>a|92 ms|2', 'w>b|76|2', 'w>c|103|2', 'w>d|143|2', 'w>e|86|2', 'w>f|487 ms|3', 'w>g|133 ms|2'],
    walk: ['The user sends one request.', 'The application calls seven backends at the same time. Six answer within 143 ms.', 'Backend 6 needs 487 ms, so the user waits 487 ms.'],
  },
  { kind: 'widget', widget: 'tail', id: 'tail-amplification', figs: [], title: 'Try it: tail latency amplification', walk: ['Set how often one call is slow and how many calls a page makes. The share of slow pages grows quickly.'] },
  {
    kind: 'panels', id: 'up-or-out', figs: [], title: 'Scaling up and scaling out',
    panels: [
      { title: 'Scale up (vertical)', lines: ['Move to a more powerful machine', 'Simple', 'Expensive at the top end'], tone: 'info' },
      { title: 'Scale out (horizontal)', lines: ['Spread load over more machines', 'Also called shared-nothing', 'Cheap parts, more complexity'], tone: 'good' },
    ],
    walk: ['Many good systems use both: a moderate number of fairly strong machines.'],
  },
  {
    kind: 'panels', id: 'three-principles', figs: [], title: 'Three design principles',
    panels: [
      { title: 'Operability', tone: 'info', lines: ['Operators can keep it running smoothly'] },
      { title: 'Simplicity', tone: 'good', lines: ['New engineers can understand it'] },
      { title: 'Evolvability', lines: ['It can be adapted to needs nobody foresaw', 'Also: extensibility, modifiability, plasticity'] },
    ],
    walk: ['Together they decide how pleasant the years after launch will be.'],
  },
];

export default diagrams;
