import type { ChapterMeta, LessonMeta } from './types';

export const course = {
  title: 'System Design Interview Course',
  basePath: '/system-design/book',
  book: "System Design Interview: An Insider's Guide (Second Edition)",
  author: 'Alex Xu',
  pdfPages: 269,
};

export const chapters: ChapterMeta[] = [
  {
    id: 'start-here', number: 0, title: 'Start here',
    summary: 'What system design interviews test, and how to use this course.',
    lessons: [{ id: 'why-system-design', title: 'Why system design interviews exist', pages: [1, 4] }],
  },
  {
    id: 'scale-to-millions', number: 1, title: 'Scale from zero to millions of users',
    summary: 'Grow one server into a multi-region system, one bottleneck at a time.',
    lessons: [
      { id: 'single-server', title: 'Single server setup', pages: [5, 7] },
      { id: 'choosing-a-database', title: 'Splitting out and choosing a database', pages: [8, 8] },
      { id: 'load-balancer', title: 'Vertical vs horizontal scaling and load balancers', pages: [9, 11] },
      { id: 'database-replication', title: 'Database replication', pages: [12, 14] },
      { id: 'cache', title: 'Cache tier', pages: [15, 16] },
      { id: 'cdn', title: 'Content delivery network (CDN)', pages: [17, 19] },
      { id: 'stateless-web-tier', title: 'Stateless web tier', pages: [20, 22] },
      { id: 'data-centers', title: 'Multiple data centers', pages: [23, 24] },
      { id: 'message-queue', title: 'Message queue', pages: [25, 25] },
      { id: 'logging-metrics-automation', title: 'Logging, metrics and automation', pages: [26, 27] },
      { id: 'database-sharding', title: 'Database scaling and sharding', pages: [28, 31] },
      { id: 'millions-and-beyond', title: 'Millions of users and beyond', pages: [32, 33] },
    ],
  },
  {
    id: 'estimation', number: 2, title: 'Back-of-the-envelope estimation',
    summary: 'Data units, latency numbers, availability nines and quick capacity maths.',
    lessons: [
      { id: 'power-of-two', title: 'Power of two and data units', pages: [34, 35] },
      { id: 'latency-numbers', title: 'Latency numbers to remember', pages: [36, 37] },
      { id: 'availability-numbers', title: 'Availability numbers and SLAs', pages: [38, 38] },
      { id: 'estimate-qps-storage', title: 'Worked example: QPS and storage', pages: [39, 41] },
    ],
  },
  {
    id: 'interview-framework', number: 3, title: 'A framework for system design interviews',
    summary: 'A four-step process, with timing, dos and don’ts.',
    lessons: [
      { id: 'what-interviewers-want', title: 'What interviewers look for', pages: [42, 42] },
      { id: 'step-1-scope', title: 'Step 1: understand the problem', pages: [43, 44] },
      { id: 'step-2-high-level', title: 'Step 2: high-level design and buy-in', pages: [44, 46] },
      { id: 'step-3-deep-dive', title: 'Step 3: design deep dive', pages: [46, 49] },
      { id: 'step-4-wrap-up', title: 'Step 4: wrap up, dos, don’ts and timing', pages: [49, 50] },
    ],
  },
  {
    id: 'rate-limiter', number: 4, title: 'Design a rate limiter',
    summary: 'Five algorithms, Redis counters and what breaks when you go distributed.',
    lessons: [
      { id: 'why-rate-limit', title: 'Why limit traffic, and scoping the problem', pages: [51, 52] },
      { id: 'where-to-put-it', title: 'Where to put the rate limiter', pages: [53, 54] },
      { id: 'bucket-algorithms', title: 'Token bucket and leaking bucket', pages: [54, 58] },
      { id: 'fixed-window', title: 'Fixed window counter', pages: [58, 60] },
      { id: 'sliding-windows', title: 'Sliding window log and counter', pages: [60, 62] },
      { id: 'limiter-architecture', title: 'Architecture, rules and response headers', pages: [62, 65] },
      { id: 'distributed-limiter', title: 'Race conditions and synchronisation', pages: [66, 67] },
      { id: 'limiter-operations', title: 'Performance, monitoring and wrap-up', pages: [67, 70] },
    ],
  },
  {
    id: 'consistent-hashing', number: 5, title: 'Design consistent hashing',
    summary: 'Move as few keys as possible when servers come and go.',
    lessons: [
      { id: 'rehashing-problem', title: 'The rehashing problem', pages: [71, 74] },
      { id: 'hash-ring', title: 'Hash space, ring and server lookup', pages: [75, 79] },
      { id: 'virtual-nodes', title: 'Two weaknesses and virtual nodes', pages: [79, 82] },
      { id: 'affected-keys', title: 'Finding affected keys, and wrap-up', pages: [82, 86] },
    ],
  },
  {
    id: 'key-value-store', number: 6, title: 'Design a key-value store',
    summary: 'CAP, quorums, vector clocks, gossip, Merkle trees and storage paths.',
    lessons: [
      { id: 'kv-basics', title: 'Key-value basics and the single server', pages: [87, 89] },
      { id: 'cap-theorem', title: 'CAP theorem', pages: [90, 92] },
      { id: 'partition-and-replication', title: 'Data partition and replication', pages: [92, 94] },
      { id: 'quorum-consistency', title: 'Quorum and consistency models', pages: [95, 96] },
      { id: 'vector-clocks', title: 'Versioning and vector clocks', pages: [97, 99] },
      { id: 'failure-detection', title: 'Gossip, sloppy quorum and hinted handoff', pages: [99, 101] },
      { id: 'merkle-trees', title: 'Merkle trees and data center outages', pages: [101, 103] },
      { id: 'write-and-read-paths', title: 'Architecture, write path and read path', pages: [104, 109] },
    ],
  },
  {
    id: 'unique-id-generator', number: 7, title: 'Design a unique ID generator',
    summary: 'From auto-increment to a 64-bit Snowflake ID.',
    lessons: [
      { id: 'id-requirements', title: 'Why auto-increment fails, and requirements', pages: [110, 111] },
      { id: 'id-options', title: 'Multi-master, UUID and ticket server', pages: [112, 114] },
      { id: 'snowflake', title: 'Snowflake deep dive', pages: [114, 118] },
    ],
  },
  {
    id: 'url-shortener', number: 8, title: 'Design a URL shortener',
    summary: 'Redirect codes, hash length, collisions and base 62.',
    lessons: [
      { id: 'shortener-scope', title: 'Scope and estimates', pages: [119, 120] },
      { id: 'shortener-api', title: 'API and 301 vs 302 redirects', pages: [121, 123] },
      { id: 'hash-and-collisions', title: 'Data model, hash length and collisions', pages: [124, 126] },
      { id: 'base-62', title: 'Base 62 conversion', pages: [126, 127] },
      { id: 'shortener-flows', title: 'Shortening and redirecting flows', pages: [127, 131] },
    ],
  },
  {
    id: 'web-crawler', number: 9, title: 'Design a web crawler',
    summary: 'A polite, robust crawler for a billion pages a month.',
    lessons: [
      { id: 'crawler-scope', title: 'What crawlers do, scope and estimates', pages: [132, 135] },
      { id: 'crawler-components', title: 'Components and workflow', pages: [136, 139] },
      { id: 'url-frontier', title: 'BFS and the URL frontier', pages: [140, 145] },
      { id: 'html-downloader', title: 'HTML downloader and robustness', pages: [145, 147] },
      { id: 'crawler-extensions', title: 'Extensibility, problem content and wrap-up', pages: [147, 150] },
    ],
  },
  {
    id: 'notification-system', number: 10, title: 'Design a notification system',
    summary: 'Push, SMS and email at millions of messages a day.',
    lessons: [
      { id: 'notification-channels', title: 'Scope and delivery channels', pages: [151, 155] },
      { id: 'notification-high-level', title: 'Contact info and high-level design', pages: [155, 159] },
      { id: 'notification-reliability', title: 'Reliability: no loss, few duplicates', pages: [160, 160] },
      { id: 'notification-components', title: 'Templates, settings, retries and monitoring', pages: [160, 162] },
      { id: 'notification-final', title: 'Updated design and wrap-up', pages: [162, 165] },
    ],
  },
  {
    id: 'news-feed', number: 11, title: 'Design a news feed system',
    summary: 'Publishing, fanout on write vs read, and a five-layer cache.',
    lessons: [
      { id: 'feed-scope', title: 'Scope and feed APIs', pages: [166, 168] },
      { id: 'feed-high-level', title: 'Publishing and building at a high level', pages: [168, 170] },
      { id: 'fanout', title: 'Fanout deep dive', pages: [171, 174] },
      { id: 'feed-retrieval', title: 'Feed retrieval, cache layers and wrap-up', pages: [174, 177] },
    ],
  },
  {
    id: 'chat-system', number: 12, title: 'Design a chat system',
    summary: 'WebSockets, message sync, group chat and online presence.',
    lessons: [
      { id: 'chat-scope', title: 'Scope of the chat app', pages: [178, 179] },
      { id: 'chat-protocols', title: 'Polling, long polling and WebSocket', pages: [180, 183] },
      { id: 'chat-high-level', title: 'Stateless, stateful and third-party services', pages: [184, 186] },
      { id: 'chat-storage', title: 'Storage, data models and message IDs', pages: [186, 189] },
      { id: 'chat-message-flow', title: 'Service discovery, 1-on-1 flow and device sync', pages: [190, 192] },
      { id: 'group-chat', title: 'Small group chat flow', pages: [192, 194] },
      { id: 'online-presence', title: 'Online presence and wrap-up', pages: [194, 199] },
    ],
  },
  {
    id: 'search-autocomplete', number: 13, title: 'Design a search autocomplete system',
    summary: 'Tries that answer the top five in constant time.',
    lessons: [
      { id: 'autocomplete-scope', title: 'Scope and estimates', pages: [200, 202] },
      { id: 'autocomplete-high-level', title: 'A simple first design', pages: [203, 205] },
      { id: 'trie', title: 'Trie data structure and optimisations', pages: [206, 210] },
      { id: 'data-gathering', title: 'Data gathering service', pages: [210, 213] },
      { id: 'query-service', title: 'Query service', pages: [213, 215] },
      { id: 'trie-operations', title: 'Trie operations, sharding and wrap-up', pages: [215, 219] },
    ],
  },
  {
    id: 'youtube', number: 14, title: 'Design YouTube',
    summary: 'Upload, transcode, stream, and keep the CDN bill under control.',
    lessons: [
      { id: 'video-scope', title: 'Scope, storage and CDN cost', pages: [220, 222] },
      { id: 'video-upload', title: 'High-level design and upload flow', pages: [223, 227] },
      { id: 'video-streaming', title: 'Streaming flow', pages: [227, 228] },
      { id: 'transcoding', title: 'Video transcoding and the DAG model', pages: [229, 231] },
      { id: 'transcoding-architecture', title: 'Transcoding architecture', pages: [231, 236] },
      { id: 'video-speed', title: 'Speed optimisations', pages: [236, 238] },
      { id: 'video-safety-cost', title: 'Safety and cost optimisations', pages: [238, 240] },
      { id: 'video-errors', title: 'Error handling and wrap-up', pages: [240, 243] },
    ],
  },
  {
    id: 'google-drive', number: 15, title: 'Design Google Drive',
    summary: 'Block storage, delta sync, versioning and strong consistency.',
    lessons: [
      { id: 'drive-scope', title: 'Scope and estimates', pages: [244, 247] },
      { id: 'drive-single-server', title: 'Single server and APIs', pages: [248, 249] },
      { id: 'drive-scale-out', title: 'Moving off one server, and sync conflicts', pages: [249, 252] },
      { id: 'drive-high-level', title: 'High-level design', pages: [252, 254] },
      { id: 'block-servers', title: 'Block servers, consistency and metadata', pages: [255, 257] },
      { id: 'drive-flows', title: 'Upload and download flows', pages: [257, 259] },
      { id: 'drive-notify-storage', title: 'Notification service and saving space', pages: [259, 260] },
      { id: 'drive-failures', title: 'Failure handling and wrap-up', pages: [260, 263] },
    ],
  },
  {
    id: 'keep-learning', number: 16, title: 'The learning continues',
    summary: 'Real architectures and engineering blogs worth reading next.',
    lessons: [{ id: 'reading-list', title: 'Real-world systems and engineering blogs', pages: [264, 269] }],
  },
];

export interface LessonRef extends LessonMeta {
  chapter: ChapterMeta;
  /** Progress key, unique across the course. */
  key: string;
  path: string;
}

export const lessonKey = (chapterId: string, lessonId: string) => `${chapterId}/${lessonId}`;

export const allLessons: LessonRef[] = chapters.flatMap((chapter) =>
  chapter.lessons.map((lesson) => {
    const key = lessonKey(chapter.id, lesson.id);
    return { ...lesson, chapter, key, path: `${course.basePath}/${key}` };
  }),
);

export const findChapter = (id: string | undefined) => chapters.find((c) => c.id === id);
export const findLesson = (key: string | undefined) => allLessons.find((l) => l.key === key);
