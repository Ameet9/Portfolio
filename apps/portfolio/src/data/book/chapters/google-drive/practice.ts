import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'drive-scope', q: 'Which feature is out of scope?', o: ['File sync', 'File revisions', 'Several people editing one document at once', 'Sharing'], a: 2, why: 'Live co-editing is a separate, hard problem.' },
    { t: 'mcq', lesson: 'drive-single-server', q: 'Which upload type suits a 5 GB file on a weak network?', o: ['Simple', 'Resumable', 'Either', 'Neither'], a: 1, why: 'It continues after an interruption.' },
    { t: 'tf', lesson: 'drive-scale-out', q: 'In a sync conflict, the version processed last silently overwrites the first.', a: false, why: 'The first processed version wins, and the later user gets a conflict.' },
    { t: 'mcq', lesson: 'drive-high-level', q: 'What does the metadata database store?', o: ['File contents', 'Information about users, files, blocks and versions', 'Only passwords', 'CDN logs'], a: 1, why: 'The files themselves are in cloud storage.' },
    { t: 'order', lesson: 'block-servers', q: 'Order the work of a block server for a new file.', items: ['Split into blocks', 'Compress', 'Encrypt', 'Upload to cloud storage'], why: 'Compression must come before encryption.' },
    { t: 'blank', lesson: 'block-servers', q: 'Sending only modified blocks is called ___ sync.', a: ['delta'], why: 'Only the difference is transferred.' },
    { t: 'mcq', lesson: 'block-servers', q: 'Why does the design use a relational database for metadata?', o: ['It is cheaper', 'ACID is natively supported', 'It needs no replication', 'It stores blocks'], a: 1, why: 'Strong consistency is required.' },
    { t: 'mcq', lesson: 'drive-flows', q: 'Which status does a file have before its blocks are stored?', o: ['uploaded', 'pending', 'deleted', 'cold'], a: 1, why: 'It changes to uploaded after the storage callback.' },
    { t: 'scenario', lesson: 'drive-notify-storage', q: 'Server-to-client notices are rare and one-way. Which technique does the book choose?', o: ['WebSocket', 'Long polling', 'Short polling every second', 'Email'], a: 1, why: 'A two-way channel is unnecessary here.' },
    { t: 'match', lesson: 'drive-failures', q: 'Match each failure with its response.', pairs: [['Load balancer', 'Secondary becomes active'], ['Cloud storage', 'Use another region'], ['Metadata DB master', 'Promote a slave'], ['API server', 'Traffic goes to another server']], why: 'Each component has its own recovery.' },
  ],
  flashcards: [
    ['Block', 'Part of a file, at most 4 MB, stored as its own object with a hash.'], ['Delta sync', 'Transfer only modified blocks.'], ['Namespace', 'Root directory of a user.'], ['Resumable upload', 'Can continue after an interruption.'],
    ['Cold storage', 'Cheap storage for data that is rarely used.'], ['Offline backup queue', 'Keeps changes for clients that are offline.'], ['ACID', 'Atomicity, consistency, isolation, durability.'], ['Sync conflict', 'Two users change the same file at the same time.'],
    ['De-duplication', 'Storing identical blocks once, found by hash.'],
  ],
  revision: ['Files are split into blocks of up to 4 MB, then compressed, encrypted and uploaded.', 'Only changed blocks are sent.', 'Metadata is in a relational database with strong consistency.', 'Upload: pending, blocks stored, callback, uploaded, notify.', 'Long polling, since notices are one-way and rare.', 'Save space: dedupe, limit versions, cold storage.'],
  assignments: [
    { title: 'Delta sync demo', task: 'Split a file into 4 MB blocks, hash them, change one byte, and show which blocks need uploading. Then insert a byte at the start and see what happens.', hint: 'Look up content-defined chunking for the second case.' },
    { title: 'Conflict handling', task: 'Build a small API that rejects a write if the base version is outdated, and a client that saves a conflicted copy.', hint: 'Use a version number and HTTP status 409.' },
  ],
  references: [
    ['Google Drive', 'https://www.google.com/drive/'], ['Upload file data', 'https://developers.google.com/drive/api/guides/manage-uploads'], ['Amazon S3', 'https://aws.amazon.com/s3'],
    ['Differential Synchronization', 'https://neil.fraser.name/writing/sync/'], ['Differential Synchronization talk', 'https://www.youtube.com/watch?v=S2Hp_1jqpY8'], ['How We’ve Scaled Dropbox', 'https://youtu.be/PE4gwstWhmc'],
    ['Tridgell and Mackerras, The rsync algorithm (1996)'], ['librsync', 'https://github.com/librsync/librsync'], ['ACID', 'https://en.wikipedia.org/wiki/ACID'],
    ['Dropbox security white paper', 'https://www.dropbox.com/static/business/resources/Security_Whitepaper.pdf'], ['Amazon S3 Glacier', 'https://aws.amazon.com/glacier/faqs/'],
  ],
};

export default practice;
