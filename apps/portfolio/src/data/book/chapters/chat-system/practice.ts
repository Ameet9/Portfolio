import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'chat-scope', q: 'What is the maximum group size in this design?', o: ['50', '100', '500', '100,000'], a: 1, why: 'The interviewer asks for up to 100 people. 500 is WeChat’s limit.' },
    { t: 'match', lesson: 'chat-protocols', q: 'Match each technique with its behaviour.', pairs: [['Polling', 'Asks at regular intervals'], ['Long polling', 'Waits until there is a message or a timeout'], ['WebSocket', 'Persistent two-way connection']], why: 'Each step reduces wasted requests.' },
    { t: 'tf', lesson: 'chat-protocols', q: 'A WebSocket connection starts as an HTTP connection.', a: true, why: 'A handshake then upgrades it.' },
    { t: 'mcq', lesson: 'chat-high-level', q: 'Which service is stateful?', o: ['User profile', 'Authentication', 'Chat service', 'Group management'], a: 2, why: 'Every client keeps a persistent connection to a chat server.' },
    { t: 'mcq', lesson: 'chat-storage', q: 'Which key decides the partition of a group message?', o: ['message_id', 'user_id', 'channel_id', 'created_at'], a: 2, why: 'All queries in a group stay within one channel.' },
    { t: 'blank', lesson: 'chat-storage', q: 'Message order is decided by ___, not created_at.', a: ['message_id', 'message id', 'messageid'], why: 'Two messages can have the same creation time.' },
    { t: 'order', lesson: 'chat-message-flow', q: 'Order the one-on-one message flow.', items: ['User A sends to chat server 1', 'Get a message id', 'Put it on the sync queue', 'Store it in the KV store', 'Forward it to chat server 2', 'Deliver it to User B'], why: 'If User B is offline, a push notification replaces the last two steps.' },
    { t: 'mcq', lesson: 'chat-message-flow', q: 'What does cur_max_message_id allow?', o: ['Encryption', 'Each device to fetch only messages it lacks', 'Larger groups', 'Faster login'], a: 1, why: 'The device asks for ids above its own maximum.' },
    { t: 'scenario', lesson: 'group-chat', q: 'Groups grow to 50,000 members. What do you change?', o: ['Copy to every inbox faster', 'Store one copy per channel', 'Use polling', 'Remove message ids'], a: 1, why: 'A copy per member is not acceptable for large groups.' },
    { t: 'scenario', lesson: 'online-presence', q: 'A user goes through a tunnel for 8 seconds. With a 30 second timeout, what do friends see?', o: ['Offline, then online', 'Online all the time', 'An error', 'Nothing at all'], a: 1, why: 'The heartbeats resume before the timeout.' },
  ],
  flashcards: [
    ['WebSocket', 'Persistent two-way connection, upgraded from HTTP.'], ['Long polling', 'The server holds the request until there is data or a timeout.'], ['Service discovery', 'Recommends the best chat server, for example with ZooKeeper.'],
    ['Message sync queue', 'An inbox per recipient.'], ['cur_max_message_id', 'Latest message id on a device.'], ['Heartbeat', 'Regular signal that a client is online.'], ['Publish-subscribe', 'Senders publish to a channel and subscribers receive.'],
    ['Stateful service', 'Keeps data about a client between requests, here the connection.'], ['Local sequence number', 'Id that is unique only within one channel.'],
  ],
  revision: ['HTTP for login and profile, WebSocket for messages and presence.', 'Relational DB for profiles, key-value store for history.', 'message_id gives order. Groups use (channel_id, message_id).', 'Flow: id, sync queue, KV store, deliver or push.', 'Small groups: copy to each inbox.', 'Presence: heartbeat and a pub/sub channel per friend pair.'],
  assignments: [
    { title: 'Two-person chat', task: 'Build a WebSocket chat with message ids, reconnect and catch-up from the last id.', hint: 'Turn your Wi-Fi off, send messages from the other side, and reconnect.' },
    { title: 'Presence simulator', task: 'Simulate 1,000 clients with random short disconnections. Count status changes with no timeout, 10 seconds and 30 seconds.', hint: 'Plot the number of changes against the timeout.' },
  ],
  references: [
    ['Erlang at Facebook', 'https://www.erlang-factory.com/upload/presentations/31/EugeneLetuchy-ErlangatFacebook.pdf'],
    ['Messenger and WhatsApp process 60 billion messages a day', 'https://www.theverge.com/2016/4/12/11415198/facebook-messenger-whatsapp-number-messages-vs-sms-f8-2016'],
    ['Long tail', 'https://en.wikipedia.org/wiki/Long_tail'], ['The Underlying Technology of Messages (Facebook Engineering)'],
    ['How Discord Stores Billions of Messages', 'https://discord.com/blog/how-discord-stores-billions-of-messages'],
    ['Announcing Snowflake', 'https://blog.twitter.com/engineering/en_us/a/2010/announcing-snowflake.html'], ['Apache ZooKeeper', 'https://zookeeper.apache.org/'],
    ['From nothing: the evolution of the WeChat background system (in Chinese)', 'https://www.infoq.cn/article/the-road-of-the-growth-weixin-background'],
    ['WhatsApp: end-to-end encryption'], ['Flannel: An Application-Level Edge Cache to Make Slack Scale', 'https://slack.engineering/flannel-an-application-level-edge-cache-to-make-slack-scale/'],
  ],
};

export default practice;
