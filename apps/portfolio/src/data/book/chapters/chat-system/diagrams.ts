import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chat-apps', figs: ['12-1'], title: 'Popular chat apps',
    panels: [
      { title: 'Personal messaging', lines: ['WhatsApp', 'Facebook Messenger', 'WeChat', 'Line'] },
      { title: 'Calls and small groups', lines: ['Google Hangouts (since retired)'] },
      { title: 'Large communities', lines: ['Discord'] },
    ],
    walk: ['The book shows six logos. They are grouped here by what each is mainly used for.'],
  },
  {
    kind: 'graph', id: 'chat-service', figs: ['12-2'], title: 'Sender, chat service and receiver',
    nodes: ['s|Sender|0,0|user', 'c|Chat service|2.4,0|svc|1. Stores the message. 2. Relays the message.', 'r|Receiver|4.8,0|user'],
    edges: ['s>c|message|1', 'c>r|message|2'],
    walk: ['The sender sends a message to the service, which stores it.', 'The service relays it to the receiver, or keeps it until the receiver is online.'],
  },
  {
    kind: 'seq', id: 'polling', figs: ['12-3'], title: 'Polling',
    actors: ['Client', 'Server'],
    msgs: ['0>1|New messages?', '1~0|No', '--connection closed', '0>1|New messages?', '1~0|No', '--connection closed', '0>1|New messages?', '1~0|Yes: here they are', '--connection closed', '0>1|New messages?', '1~0|No', '--connection closed'],
    walk: ['The client asks again and again. Most answers are "no".'],
  },
  {
    kind: 'seq', id: 'long-polling', figs: ['12-4'], title: 'Long polling',
    actors: ['Client', 'Server'],
    msgs: ['0>1|New messages?', '--server waits for messages', '1~0|Yes: here they are', '--connection closed', '0>1|New messages?', '--server waits, nothing comes', '1~0|Timeout', '--connection closed', '0>1|New messages?'],
    walk: ['The server answers only when there is a message or the timeout is reached. Then the client asks again.'],
  },
  {
    kind: 'seq', id: 'websocket', figs: ['12-5'], title: 'WebSocket',
    actors: ['Client', 'Server'],
    msgs: ['0>1|GET /ws (HTTP handshake)', '1~0|Acknowledgement', '--connection stays open', '0>1|message', '1>0|message', '1>0|message'],
    walk: ['After one handshake, both sides can send at any time.'],
  },
  {
    kind: 'graph', id: 'ws-both', figs: ['12-6'], title: 'WebSocket on both sides',
    nodes: ['s|Sender|0,0|user', 'r|Receiver|0,1.8|user', 'c|Chat service|3,0.9|svc'],
    edges: ['s=c|ws|1', 'r=c|ws|1'],
    walk: ['Both sides use the same kind of connection, which simplifies the code.'],
  },
  {
    kind: 'graph', id: 'chat-categories', figs: ['12-7'], title: 'Stateless, stateful and third party',
    nodes: ['u|User|2.1,0|user', 'l|Load balancer|2.1,1.1|lb', 'a|Service discovery|0,2.3|svc|Tells the client which chat servers it can use.', 'b|Authentication|1.4,2.3|svc', 'c|Group management|2.8,2.3|svc', 'd|User profile|4.2,2.3|svc', 'x|User 1|0,3.7|user', 'y|User 2|0,4.9|user', 's|Chat service|2,4.3|server|Holds a persistent connection to every client.', 'p|Push notification|4.2,4.3|worker'],
    edges: ['u>l|http|1', 'l>a||1', 'l>b||1', 'l>c||1', 'l>d||1', 'x=s|ws|2', 'y=s|ws|2'],
    groups: ['Stateless|0,0,4.2,2.3', 'Stateful|0,3.7,2,4.9', 'Third party|4.2,4.3,4.2,4.3'],
    walk: ['Stateless services answer normal HTTP requests behind a load balancer.', 'The chat service holds WebSocket connections. Push notifications come from a third party.'],
  },
  {
    kind: 'graph', id: 'chat-hld', figs: ['12-8'], title: 'High-level design',
    nodes: ['u|User|2.4,0|user', 'l|Load balancer|1.2,1.1|lb', 'c|Chat servers|3.4,1.3|server', 'p|Presence servers|5,1.3|server', 'a|API servers|1.2,2.6|server', 'n|Notification servers|-0.4,2.6|server', 'k1|KV store|-0.4,4|db', 'k2|KV store|1.2,4|db|Stores chat history and online status.', 'k3|KV store|4.2,4|db'],
    edges: ['u>l|http|1', 'l>a||1', 'u=c|ws|2', 'u=p|ws|2', 'a=c||3', 'a=p||3', 'a>n||3', 'n>k1||4', 'a>k2||4', 'c>k3||4', 'p>k3||4'],
    groups: ['Real-time service|3.4,1.3,5,1.3'],
    walk: ['Login, sign-up and profile use HTTP through API servers.', 'Messages and presence use WebSocket.', 'API servers work with the real-time service and trigger notifications.', 'All of them use key-value stores.'],
  },
  {
    kind: 'schema', id: 'message-tables', figs: ['12-9', '12-10'], title: 'Message tables',
    tables: [
      { name: 'message (one-on-one)', fields: ['*message_id: bigint', 'message_from: bigint', 'message_to: bigint', 'content: text', 'created_at: timestamp'] },
      { name: 'group_message', fields: ['*channel_id: bigint', '*message_id: bigint', 'user_id: bigint', 'content: text', 'created_at: timestamp'] },
    ],
    walk: ['Fields marked as key form the primary key. In group_message, channel_id is also the partition key.'],
  },
  {
    kind: 'graph', id: 'service-discovery', figs: ['12-11'], title: 'Finding a chat server',
    nodes: ['u|User A|2.2,0|user', 'l|Load balancer|0.8,1.1|lb', 'a|API servers|0.8,2.3|server', 'z|Service discovery (ZooKeeper)|0.8,3.6|svc|Registers chat servers 1 to N and picks the best one.', 'c|Chat server 2|3.8,1.4|server'],
    edges: ['u>l|login|1', 'l>a||2', 'a>z||3', 'u=c|ws|4'],
    walk: ['User A tries to log in.', 'The load balancer passes the request to API servers.', 'After authentication, discovery finds the best server, here chat server 2, and its details go back to User A.', 'User A connects to chat server 2 through WebSocket.'],
  },
  {
    kind: 'graph', id: 'one-on-one-flow', figs: ['12-12'], title: 'User A sends a message to User B',
    nodes: ['a|User A|1.4,0|user', 'c|Chat server 1|1.4,1.3|server', 'i|ID generator|-0.4,1.3|svc', 'q|Message sync queue|2.8,2.8|queue', 'k|KV store|2.8,4.1|db', 'd|Chat server 2|4.8,1.3|server|Holds User B’s connection.', 'p|PN servers|4.8,4.1|server|Push notification servers.', 'b|User B|4.8,0|user'],
    edges: ['a>c||1', 'c>i||2', 'c>q||3', 'q>k||4', 'q>d|online|5', 'q>p|offline|5', 'd>b||6'],
    walk: ['User A sends a message to chat server 1.', 'The server gets a message id from the ID generator.', 'It puts the message on the sync queue.', 'The message is stored in the key-value store.', 'If User B is online, it goes to chat server 2. If not, a push notification is sent.', 'Chat server 2 delivers it over User B’s WebSocket.'],
  },
  {
    kind: 'graph', id: 'device-sync', figs: ['12-13'], title: 'Each device has its own position',
    nodes: ['p|User A’s phone|0,0|user|cur_max_message_id = 653', 'l|User A’s laptop|3,0|user|cur_max_message_id = 842', 'c|Chat server 1|1.5,1.5|server|Holds one session for the phone and one for the laptop.', 'k|KV store|1.5,2.9|db'],
    edges: ['p=c|max id 653|1', 'l=c|max id 842|1', 'c>k|id greater than …|2'],
    walk: ['Both devices are connected, each with its own cur_max_message_id.', 'Each fetches the messages whose id is larger than its own value.'],
  },
  {
    kind: 'graph', id: 'group-send', figs: ['12-14'], title: 'Sending to a group',
    nodes: ['a|User A|0,0|user', 'c|Chat server 1|0,1.3|server', 'q1|B’s sync queue|2.2,0.7|queue|User B’s inbox.', 'q2|C’s sync queue|2.2,2|queue|User C’s inbox.', 'b|User B|4.4,0.7|user', 'd|User C|4.4,2|user'],
    edges: ['a>c||1', 'c>q1|copy|2', 'c>q2|copy|2', 'q1>b||3', 'q2>d||3'],
    walk: ['User A sends one message.', 'The server copies it to every other member’s inbox.', 'Each member reads their own inbox.'],
  },
  {
    kind: 'graph', id: 'group-receive', figs: ['12-15'], title: 'One inbox, several senders',
    nodes: ['a|User A|0,0|user', 'b|User B|0,1.8|user', 'c|Chat server 1|1.7,0|server', 'd|Chat server 2|1.7,1.8|server', 'q|C’s sync queue|3.6,0.9|queue', 'u|User C|5.4,0.9|user'],
    edges: ['a>c||1', 'b>d||1', 'c>q||2', 'd>q||2', 'q>u||3'],
    walk: ['A and B send messages through different servers.', 'Both messages arrive in User C’s inbox.', 'User C reads only that inbox.'],
  },
  {
    kind: 'graph', id: 'presence-login', figs: ['12-16'], title: 'Login',
    nodes: ['u|User A|0,0|user', 'p|Presence servers|2.4,0|server', 'k|KV store|4.6,0|db|User A: { status: online, last_active_at: timestamp }'],
    edges: ['u=p|ws connection|1', 'p>k|online|2'],
    walk: ['A WebSocket connection is made.', 'The status and last active time are stored.'],
  },
  {
    kind: 'graph', id: 'presence-logout', figs: ['12-17'], title: 'Logout',
    nodes: ['u|User A|0,0|user', 'a|API servers|1.9,0|server', 'p|Presence servers|3.7,0|server', 'k|KV store|5.5,0|db|User A: { status: offline }'],
    edges: ['u>a|logout|1', 'a>p||2', 'p>k|offline|3'],
    walk: ['The user logs out through the API servers.', 'They tell the presence servers.', 'The status becomes offline.'],
  },
  {
    kind: 'seq', id: 'heartbeat', figs: ['12-18'], title: 'Heartbeats and the 30 second limit',
    actors: ['Client', 'Presence server'],
    msgs: ['0>1|heartbeat', '--online (5 s later)', '0>1|heartbeat', '--online (5 s later)', '0>1|heartbeat', '--online', '--client disconnects', '--30 seconds without a heartbeat', '--status changes to offline'],
    walk: ['Heartbeats arrive every 5 seconds. After x = 30 seconds without one, the user is offline. The number 30 is only an example.'],
  },
  {
    kind: 'graph', id: 'presence-fanout', figs: ['12-19'], title: 'One channel per pair of friends',
    nodes: ['a|User A|0,1.3|user', 'x|Channel A-B|2,0|queue', 'y|Channel A-C|2,1.3|queue', 'z|Channel A-D|2,2.6|queue', 'b|User B|4.4,0|user', 'c|User C|4.4,1.3|user', 'd|User D|4.4,2.6|user'],
    edges: ['a>x|publish|1', 'a>y|publish|1', 'a>z|publish|1', 'b>x|subscribe|2', 'c>y|subscribe|2', 'd>z|subscribe|2'],
    groups: ['Presence servers|2,0,2,2.6'],
    walk: ['When A’s status changes, it is published to all three channels.', 'Each friend subscribes to their channel with A and gets the update.'],
  },
];

export default diagrams;
