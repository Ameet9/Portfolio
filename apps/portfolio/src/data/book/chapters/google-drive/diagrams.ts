import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'drive-ui', figs: ['15-1', '15-2'], title: 'Google Drive in the browser and on a phone',
    panels: [
      { title: 'Browser', lines: ['Menu: My Drive, Shared with me, Recent, Starred, Trash, Backups', 'List with name, owner and last modified', 'Folders: Recipes, Salad, Soup'] },
      { title: 'Phone', lines: ['Search box and account', 'Folders and files with their dates', 'Round + button to add files'] },
    ],
    walk: ['The book shows two screenshots of the same account. Both list the same files, because they are synchronised.'],
  },
  {
    kind: 'graph', id: 'drive-dirs', figs: ['15-3'], title: 'The drive/ directory',
    nodes: ['d|drive/|0,2|store', 'a|user1|1.8,0.6|plain|A namespace: the root of one user.', 'b|user2|1.8,2.2|plain', 'c|user3|1.8,3.6|plain', 'a1|recipes/|3.8,0.2|plain', 'a2|chicken_soup.txt|3.8,1|plain', 'b1|football.mov|3.8,1.8|plain', 'b2|sports.txt|3.8,2.6|plain', 'c1|best_pic_ever.png|3.8,3.6|plain'],
    edges: ['d>a||1', 'd>b||1', 'd>c||1', 'a>a1||2', 'a>a2||2', 'b>b1||2', 'b>b2||2', 'c>c1||2'],
    walk: ['One namespace per user.', 'Expanded, each shows that user’s files.'],
  },
  {
    kind: 'stack', id: 'drive-full', figs: ['15-4'], title: '/drive is almost full (GB)',
    cols: [['/drive', 1000, 0]], limit: '1 TB',
    walk: ['Only 10 MB of 1 TB is free. New uploads will fail.'],
  },
  {
    kind: 'graph', id: 'drive-shard', figs: ['15-5'], title: 'Sharding by user_id',
    nodes: ['h|user_id % 4|2.4,0|decision', 'a|Server 1|0,1.6|server', 'b|Server 2|1.6,1.6|server', 'c|Server 3|3.2,1.6|server', 'd|Server 4|4.8,1.6|server'],
    edges: ['h>a|0|1', 'h>b|1|1', 'h>c|2|1', 'h>d|3|1'],
    walk: ['The remainder of user_id divided by 4 selects the storage server.'],
  },
  {
    kind: 'graph', id: 's3-replication', figs: ['15-6'], title: 'Same-region and cross-region replication',
    nodes: ['a|Bucket|0,1|store', 'a1|Copy|1.8,0|store', 'a2|Copy|1.8,1|store', 'a3|Copy|1.8,2|store', 'b|Bucket|3.9,1|store', 'b1|Copy|6,0|store', 'b2|Copy|6,1|store', 'b3|Copy|6,2|store'],
    edges: ['a>a1||1', 'a>a2||1', 'a>a3||1', 'b>b1||2', 'b>b2||2', 'b>b3||2'],
    groups: ['Region A|0,0,1.8,2', 'Region A|3.9,0,3.9,2', 'Region B|6,0,6,2'],
    walk: ['Same-region: all copies are in region A.', 'Cross-region: the copies are in region B, so the data survives the loss of region A.'],
  },
  {
    kind: 'graph', id: 'drive-decoupled', figs: ['15-7'], title: 'Separate web, metadata and file storage',
    nodes: ['u|User|1.5,0|user', 'l|Load balancer|1.5,1.1|lb', 'a|API servers|1.5,2.2|server', 'm|Metadata DB|0,3.5|db', 'f|File storage|3,3.5|store|Amazon S3, replicated in two regions.'],
    edges: ['u>l||1', 'l>a||1', 'a>m||2', 'a>f||2'],
    walk: ['Requests go through the load balancer to any API server.', 'Metadata and files are stored in different systems.'],
  },
  {
    kind: 'graph', id: 'sync-conflict', figs: ['15-8'], title: 'Two users change the same file',
    nodes: ['a|User 1|0,0|user', 'b|User 2|0,1.8|user', 's|Our system|3,0.9|server'],
    edges: ['a>s|edit|1', 'b>s|edit|1', 's~a|synced|2', 's~b|conflict|3'],
    walk: ['Both send an update at the same time.', 'User 1’s version is processed first and goes through.', 'User 2 gets a sync conflict.'],
  },
  {
    kind: 'panels', id: 'conflict-copy', figs: ['15-9'], title: 'What user 2 sees',
    panels: [
      { title: 'Server version', tone: 'good', lines: ['SystemDesignInterview'] },
      { title: 'Local version', tone: 'bad', lines: ['SystemDesignInterview_user 2_conflicted_copy_2019-05-01'] },
      { title: 'User 2 decides', tone: 'info', lines: ['Merge both files', 'or override one with the other'] },
    ],
    walk: ['Both copies are kept, so nothing is lost.'],
  },
  {
    kind: 'graph', id: 'drive-hld', figs: ['15-10'], title: 'High-level design',
    nodes: ['u|User|2.2,0|user', 'b|Block servers|0,1.2|server', 's|Cloud storage|0,2.6|store', 'c|Cold storage|0,3.9|store', 'l|Load balancer|2.2,1.2|lb', 'a|API servers|2.2,2.6|server', 'mc|Metadata cache|1.5,3.9|cache', 'md|Metadata DB|3.1,3.9|db', 'n|Notification service|4.4,2.6|svc', 'q|Offline backup queue|6.1,2.6|queue'],
    edges: ['u>b|file|1', 'b>s|blocks|2', 's>c|inactive files|3', 'u>l|metadata|4', 'l>a||4', 's>l|upload complete|5', 'a>mc||6', 'a>md||6', 'a>n||7', 'u=n|long polling|8', 'n>q||9'],
    walk: ['Files go to block servers.', 'Block servers upload blocks to cloud storage.', 'Files that are not used for a long time move to cold storage.', 'All other requests pass the load balancer to API servers.', 'Cloud storage reports a completed upload.', 'API servers update the metadata cache and database.', 'They tell the notification service about changes.', 'Clients learn about changes through long polling.', 'Changes for offline clients wait in the backup queue.'],
  },
  {
    kind: 'graph', id: 'block-pipeline', figs: ['15-11'], title: 'Adding a new file',
    nodes: ['f|File|0,1.3|start', 'b1|Block 1|1.4,0|plain', 'b2|Block 2|1.4,1.3|plain', 'bn|Block N|1.4,2.6|plain', 'c1|Compress|2.9,0|svc', 'c2|Compress|2.9,1.3|svc', 'cn|Compress|2.9,2.6|svc', 'e1|Encrypt|4.4,0|svc', 'e2|Encrypt|4.4,1.3|svc', 'en|Encrypt|4.4,2.6|svc', 's|Cloud storage|6.2,1.3|store'],
    edges: ['f>b1||1', 'f>b2||1', 'f>bn||1', 'b1>c1||2', 'b2>c2||2', 'bn>cn||2', 'c1>e1||3', 'c2>e2||3', 'cn>en||3', 'e1>s||4', 'e2>s||4', 'en>s||4'],
    groups: ['Block servers|0,0,4.4,2.6'],
    walk: ['The file is split into blocks.', 'Every block is compressed.', 'Every block is encrypted.', 'The blocks are uploaded.'],
  },
  {
    kind: 'graph', id: 'delta-sync', figs: ['15-12'], title: 'Delta sync: only blocks 2 and 5 are sent',
    nodes: ['b1|Block 1|0,0|plain', 'b3|Block 3|0,0.8|plain', 'b5|Block 5|0,1.6|bad|Changed.', 'b7|Block 7|0,2.4|plain', 'b9|Block 9|0,3.2|plain', 'b2|Block 2|1.3,0|bad|Changed.', 'b4|Block 4|1.3,0.8|plain', 'b6|Block 6|1.3,2|plain', 'b8|Block 8|1.3,2.8|plain', 'b10|Block 10|1.3,3.6|plain', 's|Cloud storage|4,0.8|store'],
    edges: ['b2>s|changed|1', 'b5>s|changed|1'],
    groups: ['Block servers|0,0,1.3,3.6'],
    walk: ['Ten blocks are compared by hash. Two are different, so only two are uploaded.'],
  },
  {
    kind: 'schema', id: 'drive-schema', figs: ['15-13'], title: 'Metadata tables',
    tables: [
      { name: 'user', fields: ['*user_id: bigint', 'user_name: varchar', 'created_at: timestamp'] },
      { name: 'device', fields: ['*device_id: uuid', 'user_id: bigint', 'last_logged_in_at: timestamp'] },
      { name: 'workspace', fields: ['*id: bigint', 'owner_id: bigint', 'is_shared: boolean', 'created_at: timestamp'] },
      { name: 'file', fields: ['*id: bigint', 'file_name: varchar', 'relative_path: varchar', 'is_directory: boolean', 'latest_version: bigint', 'checksum: bigint', 'workspace_id: bigint', 'created_at: timestamp', 'last_modified: timestamp'] },
      { name: 'file_version', fields: ['*id: bigint', 'file_id: bigint', 'device_id: uuid', 'version_number: bigint', 'last_modified: timestamp'] },
      { name: 'block', fields: ['*block_id: bigint', 'file_version_id: bigint', 'block_order: int'] },
    ],
    relations: ['One user has many devices and many workspaces', 'One workspace has many files', 'One file has many versions', 'One version has many blocks, joined by block_order', 'Each version records the device that made it'],
    walk: ['To rebuild a version, read its rows in block, sort by block_order, and join the blocks.'],
  },
  {
    kind: 'seq', id: 'upload-sequence', figs: ['15-14'], title: 'Upload flow',
    actors: ['Client 1', 'Client 2', 'Block servers', 'Cloud storage', 'API servers', 'Metadata DB', 'Notification'],
    msgs: ['0>4|1. add file metadata', '4>5|2. status: pending', '5>6|3. notify change', '6~1|4. notify: uploading', '--at the same time', '0>2|2.1 upload file', '2>3|2.2 upload blocks', '3>4|2.3 upload complete', '4>5|2.4 status: uploaded', '5>6|2.5 notify change', '6~1|2.6 notify: uploaded'],
    walk: ['The numbers match the steps in the book. 1 to 4 handle the metadata, and 2.1 to 2.6 handle the file.'],
  },
  {
    kind: 'seq', id: 'download-sequence', figs: ['15-15'], title: 'Download flow',
    actors: ['Client 2', 'Block servers', 'Cloud storage', 'API servers', 'Metadata DB', 'Notification'],
    msgs: ['5~0|1. notify changes', '0>3|2. get changes', '3>4|3. get changes', '4~3|4. return changes', '3~0|5. return changes', '0>1|6. download blocks', '1>2|7. download blocks', '2~1|8. blocks', '1~0|9. blocks'],
    walk: ['The client learns of the change, gets the metadata, downloads the new blocks and rebuilds the file.'],
  },
  {
    kind: 'seq', id: 'drive-long-poll', figs: [], title: 'Long polling for file changes',
    actors: ['Client', 'Notification service', 'Metadata server'],
    msgs: ['0>1|open long poll', '--waiting: no changes', '--a file changes', '1~0|change detected, connection closes', '0>2|get latest changes', '2~0|metadata', '0>1|open a new long poll'],
    walk: ['The client always has one open request, and opens the next as soon as the last ends.'],
  },
  {
    kind: 'panels', id: 'direct-upload', figs: [], title: 'Block servers or direct upload?',
    panels: [
      { title: 'Through block servers (chosen)', tone: 'good', lines: ['+ Logic in one place', '+ Encryption stays on trusted servers', '− File is transferred twice'] },
      { title: 'Directly to cloud storage', tone: 'info', lines: ['+ Faster: transferred once', '− Same logic on iOS, Android and web', '− Clients can be manipulated'] },
    ],
    walk: ['There is no perfect answer. Choose by what your product needs most.'],
  },
];

export default diagrams;
