import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'three-formats', figs: ['10-1'], title: 'Three notification formats',
    panels: [
      { title: 'Push notification', lines: ['Shows on the lock screen', 'Short text from an app', 'Example: your package was delivered'] },
      { title: 'SMS', lines: ['Works without an app', 'Plain text to a phone number', 'Example: a phone outage alert'] },
      { title: 'Email', lines: ['Long, formatted content', 'Example: a New Year campaign with images and a button'] },
    ],
    walk: ['The book shows three phone screenshots here. These cards describe the same three formats.'],
  },
  {
    kind: 'graph', id: 'channels', figs: ['10-2', '10-3', '10-4', '10-5', '10-6'], title: 'One provider, four delivery routes',
    nodes: ['p|Provider|0,1.8|svc|Builds the notification and sends the request.', 'a|APNs|2.2,0|worker|Apple Push Notification service.', 'f|FCM|2.2,1.2|worker|Firebase Cloud Messaging.', 's|SMS service|2.2,2.4|worker|For example Twilio or Nexmo.', 'e|Email service|2.2,3.6|worker|For example Sendgrid or Mailchimp.', 'i|iOS|4.4,0|user', 'd|Android|4.4,1.2|user', 'm|SMS|4.4,2.4|user', 'l|Email|4.4,3.6|user'],
    edges: ['p>a||1', 'a>i||1', 'p>f||2', 'f>d||2', 'p>s||3', 's>m||3', 'p>e||4', 'e>l||4'],
    groups: ['Third-party services|2.2,0,2.2,3.6'],
    walk: ['iOS push goes through APNs.', 'Android push goes through FCM.', 'Text messages go through an SMS service.', 'Email goes through an email service.'],
  },
  {
    kind: 'graph', id: 'contact-flow', figs: ['10-7'], title: 'Collecting contact info',
    nodes: ['u|User|0,0|user', 'l|Load balancer|2.2,0|lb', 'a|API servers|3.8,0|server', 'd|DB|5.8,0|db'],
    edges: ['u>l|install or sign up|1', 'l>a||1', 'a>d|store contact info|2'],
    walk: ['A user installs the app or signs up.', 'API servers save the contact information.'],
  },
  {
    kind: 'schema', id: 'contact-tables', figs: ['10-8'], title: 'Contact tables',
    tables: [
      { name: 'user', fields: ['*user_id: bigint', 'email: varchar', 'country_code: integer', 'phone_number: integer', 'created_at: timestamp'] },
      { name: 'device', fields: ['*id: bigint', 'device_token: varchar', 'user_id: bigint', 'last_logged_in_at: timestamp'] },
    ],
    relations: ['One user has many devices (device.user_id → user.user_id)'],
    walk: ['Email and phone are stored with the user, tokens with each device. In practice store phone numbers as text, since they can begin with zero.'],
  },
  {
    kind: 'graph', id: 'notification-v1', figs: ['10-9'], title: 'First design: one notification server',
    nodes: ['a|Service 1|0,0.4|svc', 'b|Service 2|0,1.8|svc', 'c|Service N|0,3.2|svc', 'n|Notification system|1.9,1.8|bad|A single server: single point of failure and bottleneck.', 'p|APNs|3.8,0|worker', 'f|FCM|3.8,1.2|worker', 's|SMS service|3.8,2.4|worker', 'e|Email service|3.8,3.6|worker', 'i|iOS|5.5,0|user', 'd|Android|5.5,1.2|user', 'm|SMS|5.5,2.4|user', 'l|Email|5.5,3.6|user'],
    edges: ['a>n||1', 'b>n||1', 'c>n||1', 'n>p||2', 'n>f||2', 'n>s||2', 'n>e||2', 'p>i||3', 'f>d||3', 's>m||3', 'e>l||3'],
    groups: ['Third-party services|3.8,0,3.8,3.6'],
    walk: ['Services call the notification API.', 'The server builds payloads and calls third parties.', 'The third parties deliver to devices.'],
  },
  {
    kind: 'graph', id: 'notification-v2', figs: ['10-10'], title: 'Improved design with queues and workers',
    nodes: ['s|Services 1 to N|0,1.8|svc', 'n|Notification servers|1.4,1.8|server|Validate, fetch data, and queue notifications.', 'c|Cache|1.4,3.2|cache|Users, devices and templates.', 'db|DB|1.4,4.4|db', 'q1|iOS PN|3,0|queue', 'q2|Android PN|3,1.2|queue', 'q3|SMS queue|3,2.4|queue', 'q4|Email queue|3,3.6|queue', 'w1|Workers|4.4,0|worker', 'w2|Workers|4.4,1.2|worker', 'w3|Workers|4.4,2.4|worker', 'w4|Workers|4.4,3.6|worker', 'p1|APNs|5.7,0|svc', 'p2|FCM|5.7,1.2|svc', 'p3|SMS service|5.7,2.4|svc', 'p4|Email service|5.7,3.6|svc', 'd1|iOS|7,0|user', 'd2|Android|7,1.2|user', 'd3|SMS|7,2.4|user', 'd4|Email|7,3.6|user'],
    edges: ['s>n||1', 'n>c||2', 'c>db||2', 'n>q1||3', 'n>q2||3', 'n>q3||3', 'n>q4||3', 'q1>w1||4', 'q2>w2||4', 'q3>w3||4', 'q4>w4||4', 'w1~q1|retry on error|4', 'w1>p1||5', 'w2>p2||5', 'w3>p3||5', 'w4>p4||5', 'p1>d1||6', 'p2>d2||6', 'p3>d3||6', 'p4>d4||6'],
    groups: ['Third-party services|5.7,0,5.7,3.6'],
    walk: ['A service calls the notification API.', 'Servers fetch user info, device tokens and settings from the cache or database.', 'An event is sent to the matching queue.', 'Workers pull events. Failures go back to the queue.', 'Workers call the third-party services.', 'The third parties deliver to the user.'],
  },
  {
    kind: 'graph', id: 'notification-log', figs: ['10-11'], title: 'Notification log',
    nodes: ['q|iOS PN|0,0|queue', 'w|Workers|2,0|worker', 'a|APNs|4,0|svc', 'l|Notification log|2,1.5|db|Every notification is stored, so none can be lost.'],
    edges: ['q>w||1', 'w>l|persist|2', 'w>a|send|3'],
    walk: ['A worker takes an event.', 'It is persisted in the log.', 'It is sent. If that fails, the log allows a retry.'],
  },
  {
    kind: 'schema', id: 'settings-table', figs: [], title: 'Notification setting table',
    tables: [{ name: 'notification_setting', fields: ['user_id: bigInt', 'channel: varchar', 'opt_in: boolean'] }],
    walk: ['channel is push, email or SMS. opt_in says whether the user wants it.'],
  },
  {
    kind: 'stack', id: 'queue-monitoring', figs: ['10-12'], title: 'Queued messages over one minute (approximate values)',
    cols: [['09:02:10', 30, 0], ['09:02:15', 60, 0], ['09:02:20', 10, 0], ['09:02:30', 120, 0], ['09:02:35', 35, 0], ['09:02:40', 130, 0], ['09:02:45', 60, 0], ['09:02:50', 50, 0], ['09:03:00', 15, 0], ['09:03:05', 200, 0]],
    limit: '',
    walk: ['The book shows a RabbitMQ chart that ends with a jump to about 200 queued messages. If the number stays high, add workers.'],
  },
  {
    kind: 'graph', id: 'event-tracking', figs: ['10-13'], title: 'Life of a notification',
    nodes: ['s|start|0,1|start', 'p|pending|1.4,1|plain', 't|sent|2.8,1|plain', 'd|deliver|4.2,1|good', 'c|click|5.8,0|good', 'u|unsubscribe|5.8,2|bad', 'e|error|2.1,2.3|bad'],
    edges: ['s>p||1', 'p>t||2', 't>d||3', 'd>c||4', 'd>u||4', 'p>e||5', 't>e||5'],
    walk: ['The notification is created and waits.', 'It is sent to the third party.', 'It reaches the device.', 'The user clicks it or unsubscribes.', 'Errors can happen while pending or after sending.'],
  },
  {
    kind: 'graph', id: 'notification-final', figs: ['10-14'], title: 'Updated design',
    nodes: ['s|Service N|0,1.6|svc', 'n|Notification servers|1.5,1.6|server|With authentication and rate limiting.', 'c|Cache|1.5,3|cache', 'db|DB|1.5,4.2|db|Devices, settings and user info.', 'q|iOS PN|3.1,1.6|queue', 'w|Workers|4.6,1.6|worker', 'a|APNs|5.9,1.6|svc', 'i|iOS|7.1,1.6|user', 't|Notification template|3.9,3|store', 'l|Notification log|5.4,3|db', 'y|Analytics service|4.6,0|svc'],
    edges: ['s>n||1', 'n>c||2', 'c>db||2', 'n>q||3', 'n>y|send pending|3', 'q>w||4', 'w>t||4', 'w>l||4', 'w~q|retry on error|5', 'w>a||6', 'w>y|sent|6', 'a>i||6', 'i>y|click tracking|7'],
    walk: ['A verified service calls the API. The servers check its credentials and rate.', 'User info, devices and settings come from the cache or database.', 'The event is queued, and analytics records it as pending.', 'A worker fills in the template and writes to the log.', 'If sending fails, the event returns to the queue, up to a set number of times.', 'On success it goes to APNs and the phone, and analytics records it as sent.', 'Clicks are tracked.'],
  },
];

export default diagrams;
