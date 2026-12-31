import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'youtube-home', figs: ['14-1'], title: 'What the YouTube home page contains',
    panels: [
      { title: 'Side menu', lines: ['Topics: sports, gaming, movies, news', 'Settings, history and help'] },
      { title: 'Video grid', lines: ['Thumbnail and duration', 'Title and channel', 'Views and age'] },
      { title: 'In scope here', tone: 'good', lines: ['Upload a video', 'Watch a video'] },
    ],
    walk: ['The book shows a screenshot. Even this one page has more features than you can design in an hour.'],
  },
  {
    kind: 'graph', id: 'yt-overview', figs: ['14-3'], title: 'Three main components',
    nodes: ['c|Client|1.6,0|user|Computer, phone or smart TV.', 'd|CDN|0,1.8|cdn', 'a|API servers|3.2,1.8|server'],
    edges: ['c>d|streaming video|1', 'c>a|everything else|2'],
    walk: ['Video comes from the CDN.', 'All other requests go to API servers.'],
  },
  {
    kind: 'graph', id: 'yt-upload', figs: ['14-4', '14-5'], title: 'Uploading the video',
    nodes: ['u|User|2.6,0|user', 'o|Original storage|0,0|store|Blob storage for the original file.', 'l|Load balancer|2.6,1.1|lb', 'a|API servers|2.6,2.2|server', 'mc|Metadata cache|1.7,3.4|cache', 'md|Metadata DB|3.4,3.4|db|Sharded and replicated.', 't|Transcoding servers|0,4.7|worker', 'q|Completion queue|2.4,4.7|queue', 'h|Completion handler|4.8,4.7|worker', 's|Transcoded storage|0,6|store', 'c|CDN|2.4,6|cdn'],
    edges: ['u>o|upload|1', 'o>t|fetch|2', 't>s||3', 't>q|transcoding complete|3', 's>c||4', 'q>h||5', 'h>md||6', 'h>mc||6', 'a>mc||', 'a>md||', 'a>l|ready to stream|7', 'l>u||7'],
    walk: ['The video goes to original storage.', 'Transcoding servers fetch it and start.', 'When done, two things happen in parallel: the results go to transcoded storage (3a) and an event goes to the completion queue (3b).', 'Transcoded videos are distributed to the CDN (3a.1).', 'Workers in the completion handler read the event (3b.1).', 'They update the metadata database and cache (3b.1.a and 3b.1.b).', 'API servers tell the client that the video is ready (step 4 in the book).'],
  },
  {
    kind: 'graph', id: 'yt-metadata', figs: ['14-6'], title: 'Updating the metadata',
    nodes: ['u|User|1.2,0|user', 'l|Load balancer|1.2,1.2|lb', 'a|API servers|1.2,2.3|server', 'c|Metadata cache|0,3.6|cache', 'd|Metadata DB|2.4,3.6|db'],
    edges: ['u>l|update metadata|1', 'l>a||1', 'a>c||2', 'a>d||2'],
    walk: ['During the upload the client sends the file name, size, format and so on.', 'API servers update cache and database.'],
  },
  {
    kind: 'graph', id: 'yt-stream', figs: ['14-7'], title: 'Streaming from the closest edge',
    nodes: ['c|Client|0,0|user', 'd|CDN|3,0|cdn|The nearest edge server delivers the video.'],
    edges: ['d>c|streaming video|1'],
    walk: ['The client streams directly from the CDN, with no API server in between.'],
  },
  {
    kind: 'graph', id: 'dag', figs: ['14-8'], title: 'A DAG for transcoding',
    nodes: ['o|Original video|0,3|start', 'v|Video|1.5,1.4|plain', 'a|Audio|1.5,3|plain', 'm|Metadata|1.5,4.2|plain', 't1|Inspection|3.2,0|svc|Checks quality and format.', 't2|Video transcoding|3.2,0.95|svc', 't3|Thumbnail|3.2,1.9|svc', 't4|Watermark|3.2,2.85|svc', 'ae|Audio encoding|3.2,4.2|svc', 'z|Assemble|5.2,3|good'],
    edges: ['o>v||1', 'o>a||1', 'o>m||1', 'v>t1||2', 'v>t2||2', 'v>t3||2', 'v>t4||2', 'a>ae||2', 't2>z||3', 'ae>z||3'],
    groups: ['Tasks on the video|3.2,0,3.2,2.85'],
    walk: ['The original is split into video, audio and metadata.', 'Tasks on video and audio run in parallel.', 'The encoded parts are assembled.'],
  },
  {
    kind: 'graph', id: 'encodings', figs: ['14-9'], title: 'One video, several files',
    nodes: ['v|Video encodings|0,1.8|svc', 'a|360p.mp4|2.6,0|plain', 'b|480p.mp4|2.6,0.9|plain', 'c|720p.mp4|2.6,1.8|plain', 'd|1080p.mp4|2.6,2.7|plain', 'e|4k.mp4|2.6,3.6|plain'],
    edges: ['v>a||1', 'v>b||1', 'v>c||1', 'v>d||1', 'v>e||1'],
    walk: ['Each viewer gets the version that suits their screen and connection.'],
  },
  {
    kind: 'graph', id: 'transcode-pipeline', figs: ['14-10', '14-11', '14-14', '14-16', '14-18', '14-20', '14-21'], title: 'Transcoding architecture. Step through the six parts',
    nodes: ['p|Preprocessor|0,1.6|svc|Splits the video into GOPs, generates the DAG and caches data.', 'd|DAG scheduler|1.6,1.6|svc|Splits the DAG into stages of tasks.', 'r|Resource manager|3.2,1.6|svc|Assigns tasks to workers.', 'w|Task workers|4.8,1.6|worker|Run the tasks.', 't|Temporary storage|4.8,0|store|Holds GOPs and metadata until the video is done.', 'e|Encoded video|6.4,1.6|good|For example funny_720p.mp4.'],
    edges: ['p>t|GOPs, metadata|1', 'p>d||2', 'd>r|tasks|3', 'r>w|run task|4', 'w>t||5', 'w>e||6'],
    walk: ['The preprocessor splits the video and stores the segments and metadata in temporary storage.', 'It hands the generated DAG to the DAG scheduler.', 'The scheduler splits it into stages and queues the tasks in the resource manager.', 'The resource manager picks the best worker for each task.', 'Workers read from and write to temporary storage.', 'The encoded video is the final output.'],
  },
  {
    kind: 'graph', id: 'simple-dag', figs: ['14-12'], title: 'The simplest DAG',
    nodes: ['a|Download|0,0|svc', 'b|Transcode|2.4,0|svc'], edges: ['a>b||1'],
    walk: ['Two nodes and one edge: transcoding begins after the download.'],
  },
  {
    kind: 'graph', id: 'dag-stages', figs: ['14-15'], title: 'Stages created by the DAG scheduler',
    nodes: ['o|Original video|0,2|start', 'v|Video|2.2,1|plain', 'a|Audio|2.2,2.2|plain', 'm|Metadata|2.2,3.3|plain', 've|Video encoding|4.4,0.2|svc', 't|Thumbnail|4.4,1.2|svc', 'ae|Audio encoding|4.4,2.2|svc'],
    edges: ['o>v||1', 'o>a||1', 'o>m||1', 'v>ve||2', 'v>t||2', 'a>ae||2'],
    groups: ['Stage 1|2.2,1,2.2,3.3', 'Stage 2|4.4,0.2,4.4,2.2'],
    walk: ['Stage 1 separates video, audio and metadata.', 'Stage 2 encodes the video, creates the thumbnail and encodes the audio.'],
  },
  {
    kind: 'graph', id: 'resource-manager', figs: ['14-17'], title: 'Inside the resource manager',
    nodes: ['t|Task queue|0,0|queue|Priority queue of tasks to run.', 'w|Worker queue|0,1.4|queue|Priority queue with worker utilisation.', 'r|Running queue|0,2.8|queue|Running tasks and their workers.', 's|Task scheduler|2.9,1.4|svc', 'k|Task workers|5.4,1.4|worker|Watermark, encoder, thumbnail and merger workers.'],
    edges: ['s>t|get top task|1', 's>w|get best worker|2', 's>k|run task|3', 's>r|record, then remove|4'],
    groups: ['Resource manager|0,0,2.9,2.8'],
    walk: ['The scheduler gets the task with the highest priority.', 'It gets the best worker for it.', 'It tells that worker to run the task.', 'It records the task and worker in the running queue, and removes the entry when the job is done.'],
  },
  {
    kind: 'panels', id: 'task-workers', figs: ['14-19'], title: 'Kinds of task workers',
    panels: [{ title: 'Watermark', lines: ['Adds the overlay'] }, { title: 'Encoder', lines: ['Converts video and audio'] }, { title: 'Thumbnail', lines: ['Creates preview images'] }, { title: 'Merger', lines: ['Joins the finished parts'] }],
    walk: ['Each group of workers handles its own kind of task.'],
  },
  {
    kind: 'graph', id: 'gop-split', figs: ['14-22'], title: 'Splitting by GOP',
    nodes: ['o|Original video|0,0|start', 'a|GOP 1|2.6,0|plain', 'b|GOP 2|3.8,0|plain', 'c|…|5,0|plain|More groups.', 'n|GOP N|6.2,0|plain'],
    edges: ['o>a|split|1', 'a-b||1', 'b-c||1', 'c-n||1'],
    walk: ['Each GOP can be uploaded, encoded and played by itself.'],
  },
  {
    kind: 'graph', id: 'gop-upload', figs: ['14-23'], title: 'Uploading chunks in parallel',
    nodes: ['c|Client|4.4,1.1|user', 'g1|GOP 1|2.4,0|plain', 'g2|GOP 2|2.4,1.1|plain', 'g3|GOP 3|2.4,2.2|plain', 'o|Original storage|0,1.1|store'],
    edges: ['c>g1||1', 'c>g2||1', 'c>g3||1', 'g1>o||2', 'g2>o||2', 'g3>o||2'],
    walk: ['The client splits the video into GOPs.', 'All of them upload at the same time. If one fails, only that one is sent again.'],
  },
  {
    kind: 'panels', id: 'upload-centers', figs: ['14-24'], title: 'Upload centers around the world',
    panels: [{ title: 'North America', lines: ['Serves uploads from the United States'] }, { title: 'South America', lines: ['Serves uploads from Brazil and neighbours'] }, { title: 'Europe', lines: ['Serves uploads from Europe'] }, { title: 'Asia', lines: ['Serves uploads from China and neighbours'] }],
    walk: ['The book marks four centers on a world map. Users upload to the closest one.'],
  },
  {
    kind: 'graph', id: 'modules-chain', figs: ['14-25'], title: 'Before: every step waits for the previous one',
    nodes: ['o|Original storage|0,0|store', 'd|Download module|1.7,0|worker', 'e|Encoding module|3.4,0|worker', 'u|Upload module|3.4,1.5|worker', 's|Encoded storage|1.7,1.5|store', 'c|CDN|0,1.5|cdn'],
    edges: ['o>d|segments|1', 'd>e|segments|2', 'e>u|encoded|3', 'u>s|encoded|4', 's>c||5'],
    walk: ['The download module fetches segments.', 'The encoder needs its output.', 'The upload module needs the encoded files.', 'They go to encoded storage.', 'Finally they reach the CDN.'],
  },
  {
    kind: 'graph', id: 'modules-queues', figs: ['14-26'], title: 'After: queues between the modules',
    nodes: ['o|Original storage|0,1.3|store', 'q1|Message queue|1,0|queue', 'd|Download module|2,1.3|worker', 'q2|Message queue|3,0|queue', 'e|Encoding module|4,1.3|worker', 'q3|Message queue|5,0|queue', 'u|Upload module|6,1.3|worker', 'q4|Message queue|5,2.6|queue', 's|Encoded storage|3,2.6|store', 'c|CDN|1,2.6|cdn'],
    edges: ['o>q1||1', 'q1>d||1', 'd>q2||2', 'q2>e||2', 'e>q3||3', 'q3>u||3', 'u>q4||4', 'q4>s||4', 's>c||5'],
    walk: ['Storage events go to a queue, and the download module takes them.', 'The encoder takes any event in its queue and no longer waits for the download module.', 'The upload module works the same way.', 'Results are stored.', 'They are sent to the CDN.'],
  },
  {
    kind: 'graph', id: 'presigned-url', figs: ['14-27'], title: 'Uploading with a pre-signed URL',
    nodes: ['u|User|3,0|user', 'a|API servers|3,1.7|server', 'o|Original storage|0,0|store'],
    edges: ['u>a|POST /upload|1', 'a>u|pre-signed URL|2', 'u>o|upload video|3'],
    walk: ['The client asks for a pre-signed URL.', 'API servers return a URL that permits access to one object.', 'The client uploads directly to storage with it.'],
  },
  {
    kind: 'graph', id: 'cdn-split', figs: ['14-28'], title: 'CDN for popular videos only',
    nodes: ['u|User|0,1|user', 'c|CDN|3,0|cdn', 's|Video servers|3,2|server|High-capacity storage for the long tail.'],
    edges: ['u>c|most popular videos|1', 'u>s|other videos|2'],
    walk: ['Popular videos come from the CDN.', 'The many rarely watched ones come from cheaper video servers.'],
  },
];

export default diagrams;
