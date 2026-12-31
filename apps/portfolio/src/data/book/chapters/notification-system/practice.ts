import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'match', lesson: 'notification-channels', q: 'Match each channel with its service.', pairs: [['iOS push', 'APNs'], ['Android push', 'FCM'], ['SMS', 'Twilio'], ['Email', 'Sendgrid']], why: 'Every channel is delivered by a third party.' },
    { t: 'mcq', lesson: 'notification-channels', q: 'Which two things does a provider need to send an iOS push?', o: ['Email and password', 'Device token and payload', 'Phone number and SMS text', 'IP address and port'], a: 1, why: 'The token identifies the device and the payload is the JSON content.' },
    { t: 'mcq', lesson: 'notification-high-level', q: 'Why does each notification type have its own queue?', o: ['It uses less memory', 'An outage at one provider does not affect the others', 'It guarantees order', 'It removes the need for workers'], a: 1, why: 'Queues isolate failures.' },
    { t: 'order', lesson: 'notification-high-level', q: 'Order the sending flow.', items: ['A service calls the API', 'Servers fetch user info and settings', 'The event enters a queue', 'A worker pulls the event', 'The third-party service is called', 'The device receives it'], why: 'This is the numbered flow of the improved design.' },
    { t: 'tf', lesson: 'notification-reliability', q: 'With a dedupe check, exactly-once delivery is guaranteed.', a: false, why: 'Dedupe reduces duplicates but cannot rule them out.' },
    { t: 'blank', lesson: 'notification-reliability', q: 'Dedupe checks whether the ___ was seen before.', a: ['event ID', 'event id', 'eventid', 'ID', 'id'], why: 'The same event keeps its ID across retries.' },
    { t: 'scenario', lesson: 'notification-components', q: 'The queue keeps growing while the provider is healthy. What do you do?', o: ['Add workers', 'Delete the queue', 'Disable the log', 'Add templates'], a: 0, why: 'Workers do not process events fast enough.' },
    { t: 'mcq', lesson: 'notification-components', q: 'What must be checked before every send?', o: ['Whether the user opted in to that channel', 'The user’s age', 'The size of the cache', 'The replica count'], a: 0, why: 'Users can opt out per channel.' },
    { t: 'mcq', lesson: 'notification-final', q: 'Which additions belong to the notification servers in the final design?', o: ['Templates and logs', 'Authentication and rate limiting', 'Click tracking', 'APNs and FCM'], a: 1, why: 'They protect the entrance of the system.' },
  ],
  flashcards: [
    ['APNs', 'Apple Push Notification service.'], ['FCM', 'Firebase Cloud Messaging, used for Android.'], ['Device token', 'Identifies a device for push.'], ['Payload', 'JSON content of a push notification.'],
    ['Notification log', 'Persistent record used for retries and audits.'], ['Dedupe', 'Discard events whose ID was already seen.'], ['At least once', 'Never lost, but may be repeated.'],
    ['appKey / appSecret', 'Credentials that secure push APIs.'], ['Queued notifications', 'The key metric. If high, add workers.'],
  ],
  revision: ['Three formats, four routes: APNs, FCM, SMS, email.', 'Servers, one queue per type, workers, third parties.', 'Persist and retry. Delivery is at least once.', 'Check settings, cap frequency, use templates.', 'Monitor queue depth and track pending, sent, delivered, clicked, unsubscribed.'],
  assignments: [
    { title: 'Mini notification service', task: 'Build an API that queues messages, a worker with a fake provider that fails 20% of the time, retries with backoff, a log and dedupe.', hint: 'Kill the worker between send and log to see a duplicate happen.' },
  ],
  references: [
    ['Twilio SMS', 'https://www.twilio.com/sms'], ['Nexmo SMS', 'https://www.nexmo.com/products/sms'], ['Sendgrid', 'https://sendgrid.com/'], ['Mailchimp', 'https://mailchimp.com/'],
    ['You Cannot Have Exactly-Once Delivery', 'https://bravenewgeek.com/you-cannot-have-exactly-once-delivery/'], ['Security in Push Notifications (IBM Cloud docs)'], ['RabbitMQ', 'https://bit.ly/2sotIa6'],
  ],
};

export default practice;
