import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'single-server', figs: ['1-1', '1-2'], title: 'One server and its request flow',
    nodes: ['u|Browser or app|0,0|user', 'd|DNS|2,0|dns', 'w|Web server|0,1.6|server|Runs the web app, database, cache and everything else on one machine.'],
    edges: ['u>d|api.mysite.com|1', 'd>u|15.125.23.214|2', 'u>w|HTTP request|3', 'w>u|HTML or JSON|4'],
    walk: ['The client asks DNS for the address of the domain.', 'DNS returns the IP address.', 'The client sends an HTTP request to that IP.', 'The web server returns an HTML page or JSON.'],
  },
  {
    kind: 'graph', id: 'separate-database', figs: ['1-3'], title: 'Web tier and data tier on separate servers',
    nodes: ['u|Browser or app|0,0|user', 'd|DNS|2,0|dns', 'w|Web server|0,1.6|server', 'b|Database|2,1.6|db'],
    edges: ['u>d|domain name|1', 'd>u|IP address|1', 'u>w|www / api|2', 'w>b|read, write, update|3', 'b>w|return data|4'],
    groups: ['Web tier|0,1.6,0,1.6', 'Data tier|2,1.6,2,1.6'],
    walk: ['The client resolves the domain name.', 'Web and mobile requests go to the web server.', 'The web server reads and writes data on a separate database server.', 'The database returns the data.'],
  },
  {
    kind: 'graph', id: 'load-balancer', figs: ['1-4'], title: 'Load balancer in front of two web servers',
    nodes: ['u|Browser or app|1,0|user', 'd|DNS|3,0|dns|Maps mywebsite.com to 88.88.88.1, the public IP of the load balancer.', 'l|Load balancer|1,1.3|lb', 's1|Server 1|0,2.7|server', 's2|Server 2|2,2.7|server'],
    edges: ['u>d|mywebsite.com|1', 'u>l|public IP 88.88.88.1|2', 'l>s1|private 10.0.0.1|3', 'l>s2|private 10.0.0.2|3'],
    groups: ['Load-balanced set|0,2.7,2,2.7'],
    walk: ['DNS resolves the domain to the load balancer’s public IP.', 'The client connects to the load balancer, never to a web server directly.', 'The load balancer forwards each request to a healthy server over a private IP.'],
  },
  {
    kind: 'graph', id: 'db-replication', figs: ['1-5'], title: 'One master, several slaves',
    nodes: ['w|Web servers|1,0|server', 'm|Master DB|0,1.5|db|Takes every insert, update and delete.', 'a|Slave DB 1|3,0|db', 'b|Slave DB 2|3,1.5|db', 'c|Slave DB 3|3,3|db'],
    edges: ['w>m|writes|1', 'm~a|replicate|2', 'm~b|replicate|2', 'm~c|replicate|2', 'w>a|reads|3', 'w>b|reads|3', 'w>c|reads|3'],
    walk: ['All writes go to the master.', 'The master copies its data to every slave.', 'Reads are spread over the slaves.'],
  },
  {
    kind: 'graph', id: 'lb-and-replication', figs: ['1-6'], title: 'Load balancer plus database replication',
    nodes: ['u|Browser or app|1,0|user', 'd|DNS|3,0|dns', 'l|Load balancer|1,1.2|lb', 's1|Server 1|0,2.5|server', 's2|Server 2|2,2.5|server', 'm|Master DB|0,4|db', 'r|Slave DB|2,4|db'],
    edges: ['u>d|domain name|1', 'u>l|IP address|2', 'l>s1||3', 'l>s2||3', 's1>r|read|4', 's2>r|read|4', 's1>m|write|5', 's2>m|write|5', 'm~r|replicate|5'],
    groups: ['Web tier|0,2.5,2,2.5', 'Data tier|0,4,2,4'],
    walk: ['The user gets the load balancer’s IP address from DNS.', 'The user connects to the load balancer.', 'The request goes to server 1 or server 2.', 'A web server reads user data from a slave.', 'Writes, updates and deletes go to the master, which replicates them.'],
  },
  {
    kind: 'graph', id: 'cache-tier', figs: ['1-7'], title: 'Cache between web server and database',
    nodes: ['w|Web server|0,0|server', 'c|Cache|1.6,0|cache', 'b|Database|3.2,0|db'],
    edges: ['c>w|hit: return|1', 'b>c|miss: load and save|2', 'c>w|then return|3'],
    walk: ['If the data is in the cache, it is read from there.', 'If not, it is loaded from the database and saved in the cache.', 'The data is returned to the web server.'],
  },
  {
    kind: 'graph', id: 'spof', figs: ['1-8'], title: 'A single point of failure',
    nodes: ['a|Desktop 1|0,0|user', 'b|Desktop 2|0,1.2|user', 'c|Laptop (Wi-Fi)|0,2.4|user', 'r|Router|1.8,1.2|bad|The only path to the server. If it fails, nobody gets through.', 's|Application server|3.6,1.2|server'],
    edges: ['a-r||1', 'b-r||1', 'c-r||1', 'r-s||2'],
    walk: ['Every client depends on the same router.', 'When the router fails, the healthy application server is unreachable for everyone.'],
  },
  {
    kind: 'graph', id: 'cdn-latency', figs: ['1-9'], title: 'Nearby CDN vs distant origin',
    nodes: ['a|Client|0,0|user', 'c|CDN edge|1.8,1.4|cdn', 'o|Origin|3.6,0|server|Holds the original image.'],
    edges: ['a>o|120 ms without CDN|1', 'a>c|40 ms with CDN|2', 'o~c|image copied once|3'],
    walk: ['Without a CDN, the client waits about 120 ms for the origin.', 'With a CDN, the nearby edge answers in about 40 ms.', 'The edge keeps a copy of the image from the origin.'],
  },
  {
    kind: 'graph', id: 'cdn-flow', figs: ['1-10'], title: 'How a CDN fills and serves its cache',
    nodes: ['a|User A|0,0|user', 'b|User B|0,1.8|user', 'c|CDN|2,0.9|cdn', 's|Origin server|4,0.9|server|A web server or online storage such as Amazon S3.'],
    edges: ['a>c|get image.png|1', 'c~s|not cached: fetch|2', 's~c|image + TTL|3', 'c>a|return image|4', 'b>c|get image.png|5', 'c>b|from cache|6'],
    walk: ['User A requests image.png from the CDN’s URL.', 'The CDN does not have it, so it asks the origin.', 'The origin returns the file, with an optional Time-to-Live (TTL) header saying how long to cache it.', 'The CDN stores the image and returns it to user A.', 'User B asks for the same image.', 'The CDN returns its cached copy, as long as the TTL has not expired.'],
  },
  {
    kind: 'graph', id: 'design-cdn-cache', figs: ['1-11'], title: 'Design with CDN and cache added',
    nodes: ['d|DNS|0,0|dns', 'u|Browser or app|1.5,0|user', 'n|CDN|3,0|cdn', 'l|Load balancer|1.5,1.2|lb', 's1|Server 1|0.7,2.4|server', 's2|Server 2|2.3,2.4|server', 'c|Cache|4,2.4|cache', 'm|Master DB|0.7,3.8|db', 'r|Slave DB|2.3,3.8|db'],
    edges: ['u>d||', 'u>n|static files|1', 'u>l|requests|', 'l>s1||', 'l>s2||', 's2>c|cached reads|2', 's1>m|write|', 's2>r|read|', 'm~r|replicate|'],
    groups: ['Web tier|0.7,2.4,2.3,2.4', 'Data tier|0.7,3.8,2.3,3.8'],
    walk: ['JavaScript, CSS and images come from the CDN, not the web servers.', 'Both web servers check the cache first, which lightens the database load. One line is drawn for clarity.'],
  },
  {
    kind: 'graph', id: 'stateful', figs: ['1-12'], title: 'Stateful: each user is tied to one server',
    nodes: ['a|User A|0,0|user', 'b|User B|1.4,0|user', 'c|User C|2.8,0|user', 's1|Server 1|0,1.5|server|Holds session data and profile image for user A only.', 's2|Server 2|1.4,1.5|server|Holds session data and profile image for user B only.', 's3|Server 3|2.8,1.5|server|Holds session data and profile image for user C only.'],
    edges: ['a>s1|must go here|1', 'b>s2|must go here|1', 'c>s3|must go here|1'],
    walk: ['Each server stores one user’s session and profile image, so requests must always reach the same server.'],
  },
  {
    kind: 'graph', id: 'stateless', figs: ['1-13'], title: 'Stateless: any server can answer',
    nodes: ['a|User A|0,0|user', 'b|User B|1.4,0|user', 'c|User C|2.8,0|user', 'w|Web servers|1.4,1.4|server', 's|Shared storage|1.4,2.8|store|Holds all session state, outside the web servers.'],
    edges: ['a>w|HTTP|1', 'b>w|HTTP|1', 'c>w|HTTP|1', 'w>s|fetch state|2'],
    walk: ['Requests from any user can go to any web server.', 'The server fetches session state from the shared store.'],
  },
  {
    kind: 'graph', id: 'design-stateless', figs: ['1-14'], title: 'Design with a stateless, autoscaled web tier',
    nodes: ['d|DNS|0,0|dns', 'u|Browser or app|1.5,0|user', 'n|CDN|3,0|cdn', 'l|Load balancer|1.5,1.2|lb', 'w|Servers 1 to 4|1.5,2.4|server|Servers are added and removed automatically with traffic.', 'r1|Slave DB|0,3.9|db', 'm|Master DB|1.2,3.9|db', 'r2|Slave DB|2.4,3.9|db', 'c|Cache|3.8,3.9|cache', 'q|NoSQL|5,3.9|store|Stores session data, shared by all web servers.'],
    edges: ['u>d||', 'u>n||', 'u>l||', 'l>w|autoscale|1', 'w~r1|read|', 'w>m|write|', 'w~r2|read|', 'm~r1|replicate|', 'm~r2|replicate|', 'w>c||', 'w>q|session data|2'],
    groups: ['Data tier|0,3.9,2.4,3.9'],
    walk: ['The web tier scales automatically because servers hold no state.', 'Session data lives in a shared NoSQL store.'],
  },
  {
    kind: 'graph', id: 'two-data-centers', figs: ['1-15'], title: 'Normal operation: traffic split by location',
    nodes: ['u|Browser or app|2,0|user', 'd|DNS|0.4,0|dns|GeoDNS picks a data center by user location.', 'n|CDN|3.6,0|cdn', 'l|Load balancer|2,1.1|lb', 'w1|Web servers|0.6,2.4|server', 'w2|Web servers|3.4,2.4|server', 'b1|Databases|0,3.7|db', 'c1|Caches|1.2,3.7|cache', 'b2|Databases|2.8,3.7|db', 'c2|Caches|4,3.7|cache', 'q|NoSQL|2,5|store'],
    edges: ['u>d||', 'u>n||', 'u>l||', 'l>w1|geo-routed x%|1', 'l>w2|geo-routed 100-x%|1', 'w1>b1||2', 'w1>c1||2', 'w2>b2||2', 'w2>c2||2', 'w1>q||3', 'w2>q||3'],
    groups: ['DC1 US-East|0,2.4,1.2,3.7', 'DC2 US-West|2.8,2.4,4,3.7'],
    walk: ['GeoDNS sends x% of users to US-East and the rest to US-West.', 'Each data center has its own web servers, databases and caches.', 'Session state sits in a NoSQL store reachable from both.'],
  },
  {
    kind: 'graph', id: 'data-center-failover', figs: ['1-16'], title: 'Failover: US-West is down',
    nodes: ['u|Browser or app|2,0|user', 'l|Load balancer|2,1.1|lb', 'w1|Web servers|0.6,2.4|server', 'w2|Web servers|3.4,2.4|bad|Offline.', 'b1|Databases|0,3.7|db', 'c1|Caches|1.2,3.7|cache', 'b2|Databases|2.8,3.7|bad|Offline.', 'c2|Caches|4,3.7|bad|Offline.', 'q|NoSQL|2,5|store'],
    edges: ['u>l||', 'l>w1|100% traffic|1', 'l~w2|blocked|2', 'w1>b1||1', 'w1>c1||1', 'w1>q||1'],
    groups: ['DC1 US-East|0,2.4,1.2,3.7', 'DC2 US-West (offline)|2.8,2.4,4,3.7'],
    walk: ['All traffic is sent to US-East.', 'Nothing is routed to US-West until it recovers.'],
  },
  {
    kind: 'graph', id: 'message-queue', figs: ['1-17'], title: 'Producer, queue and consumer',
    nodes: ['p|Producer|0,0|svc', 'q|Message queue|2,0|queue', 'c|Consumer|4,0|svc'],
    edges: ['p>q|publish|1', 'c~q|subscribe|2', 'q>c|consume|3'],
    walk: ['The producer publishes a message.', 'The consumer subscribes to the queue.', 'The consumer receives messages and does the work.'],
  },
  {
    kind: 'graph', id: 'photo-queue', figs: ['1-18'], title: 'Photo processing in the background',
    nodes: ['p|Web servers|0,0|server|The producer.', 'q|Photo queue|2,0|queue', 'c|Photo workers|4,0|worker|The consumer: crops, sharpens and blurs photos.'],
    edges: ['p>q|publish job|1', 'q>c|consume|2'],
    walk: ['Web servers publish photo jobs and answer the user straight away.', 'Workers pick up jobs and process them asynchronously.'],
  },
  {
    kind: 'graph', id: 'design-queue-tools', figs: ['1-19'], title: 'Design with a message queue and tools',
    nodes: ['u|Browser or app|1.2,0|user', 'd|DNS|0,0|dns', 'n|CDN|2.4,0|cdn', 'l|Load balancer|1.2,1.1|lb', 'w|Web servers|1.2,2.3|server', 'q|Message queue|3,2.3|queue', 'b|Databases|0,3.7|db', 'c|Caches|1.2,3.7|cache', 'k|Workers|3,3.7|worker', 's|NoSQL|4.6,3.7|store', 't|Tools|1.5,5|svc|Logging, metrics, monitoring and automation.'],
    edges: ['u>d||', 'u>n||', 'u>l||', 'l>w||', 'w>q|publish|1', 'q>k|consume|1', 'w>b||', 'w>c||', 'w>s||', 't~c|observe|2'],
    groups: ['DC1|0,2.3,3,3.7'],
    walk: ['Web servers hand slow work to workers through the queue.', 'Logging, metrics, monitoring and automation cover the whole data center.'],
  },
  {
    kind: 'panels', id: 'vertical-vs-horizontal', figs: ['1-20'], title: 'Scale up vs scale out',
    panels: [
      { title: 'Vertical scaling', lines: ['small server', '↓ more CPU, RAM, disk', 'medium server', '↓ more CPU, RAM, disk', 'large server (hardware limit)'], tone: 'info' },
      { title: 'Horizontal scaling', lines: ['server  server', '→ add servers', 'server  server  server  server', '→ add servers', '8 servers, and still growing'], tone: 'good' },
    ],
    walk: ['Vertical scaling makes one machine bigger until the hardware runs out.', 'Horizontal scaling adds machines of the same size.'],
  },
  {
    kind: 'graph', id: 'shard-routing', figs: ['1-21'], title: 'Routing a user to a shard',
    nodes: ['h|user_id % 4|2.1,0|decision|The hash function. The remainder is the shard number.', 's0|Shard 0|0,1.6|db', 's1|Shard 1|1.4,1.6|db', 's2|Shard 2|2.8,1.6|db', 's3|Shard 3|4.2,1.6|db'],
    edges: ['h>s0|0|1', 'h>s1|1|1', 'h>s2|2|1', 'h>s3|3|1'],
    walk: ['Divide the user id by 4. The remainder picks the shard. User 13 gives 1, so shard 1.'],
  },
  {
    kind: 'panels', id: 'shard-tables', figs: ['1-22'], title: 'The users table, spread over four shards',
    panels: [
      { title: 'Shard 0', lines: ['user_id', '0', '4', '8', '12 …'] },
      { title: 'Shard 1', lines: ['user_id', '1', '5', '9', '13 …'] },
      { title: 'Shard 2', lines: ['user_id', '2', '6', '10', '14 …'] },
      { title: 'Shard 3', lines: ['user_id', '3', '7', '11', '15 …'] },
    ],
    walk: ['Every shard has the same table structure.', 'Each user id appears on exactly one shard.'],
  },
  {
    kind: 'graph', id: 'design-sharded', figs: ['1-23'], title: 'Final design with sharded databases and NoSQL',
    nodes: ['u|Browser or app|1.2,0|user', 'd|DNS|0,0|dns', 'n|CDN|2.4,0|cdn', 'l|Load balancer|1.2,1.1|lb', 'w|Web servers|1.2,2.3|server', 'q|Message queue|3,2.3|queue', 'b|DB shards 1…n|0,3.7|db', 'c|Caches|1.2,3.7|cache', 'k|Workers|3,3.7|worker', 's|NoSQL|4.6,3.7|store', 't|Tools|1.5,5|svc|Logging, metrics, monitoring and automation.'],
    edges: ['u>d||', 'u>n||', 'u>l||', 'l>w||', 'w>q||', 'q>k||', 'w>b|by shard key|1', 'w>c||', 'w>s|non-relational data|2', 't~c||'],
    groups: ['DC1|0,2.3,3,3.7'],
    walk: ['The relational data is sharded to handle growing traffic.', 'Features that do not need relations move to NoSQL.'],
  },
];

export default diagrams;
