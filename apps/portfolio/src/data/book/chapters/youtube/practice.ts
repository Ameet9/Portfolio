import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'video-scope', q: 'How much new video is stored per day in the estimate?', o: ['15 TB', '150 TB', '1.5 PB', '15 PB'], a: 1, why: '5 million × 10% × 300 MB = 150 TB.' },
    { t: 'mcq', lesson: 'video-upload', q: 'Which requests do not go through API servers?', o: ['Sign-up', 'Metadata updates', 'Video streaming', 'Recommendations'], a: 2, why: 'Video is streamed from the CDN.' },
    { t: 'order', lesson: 'video-upload', q: 'Order the upload flow.', items: ['Upload to original storage', 'Transcode', 'Save to transcoded storage and queue an event', 'Handler updates metadata', 'Client is told the video is ready'], why: 'Distribution to the CDN runs next to the metadata update.' },
    { t: 'tf', lesson: 'video-streaming', q: 'With streaming, the complete video must be on the device before playback starts.', a: false, why: 'The client loads a little at a time.' },
    { t: 'match', lesson: 'transcoding', q: 'Match each term with an example.', pairs: [['Container', '.mp4'], ['Codec', 'H.264'], ['Streaming protocol', 'HLS']], why: 'A container holds the streams, a codec compresses them, and a protocol transfers them.' },
    { t: 'blank', lesson: 'transcoding', q: 'DAG stands for directed ___ graph.', a: ['acyclic'], why: 'It has no cycles, so a valid order always exists.' },
    { t: 'mcq', lesson: 'transcoding-architecture', q: 'Which component decides which worker runs a task?', o: ['Preprocessor', 'DAG scheduler', 'Resource manager', 'Temporary storage'], a: 2, why: 'Its task scheduler uses the task and worker queues.' },
    { t: 'mcq', lesson: 'video-speed', q: 'What do message queues between modules achieve?', o: ['Smaller files', 'Loose coupling and parallel work', 'Better quality', 'Encryption'], a: 1, why: 'Modules no longer wait for each other’s output.' },
    { t: 'scenario', lesson: 'video-safety-cost', q: 'Most of your CDN bill comes from videos with fewer than 10 views a month. What do you do?', o: ['Add more regions', 'Serve them from your own video servers', 'Encode them in 4K', 'Delete them'], a: 1, why: 'Only popular videos justify the CDN price.' },
    { t: 'scenario', lesson: 'video-errors', q: 'An uploaded file is not a video at all. What should happen?', o: ['Retry forever', 'Stop its tasks and return an error code', 'Send it to the CDN', 'Restart the workers'], a: 1, why: 'This is a non-recoverable error.' },
  ],
  flashcards: [
    ['Transcoding', 'Converting video into other formats, bitrates and resolutions.'], ['Bitrate', 'How many bits the player handles each second.'], ['Container', 'Holds video, audio and metadata, for example .mp4.'], ['Codec', 'Compression algorithm such as H.264, VP9 or HEVC.'],
    ['GOP', 'Group of Pictures. An independently playable chunk.'], ['DAG', 'Directed acyclic graph describing tasks and dependencies.'], ['Pre-signed URL', 'Temporary permission for one storage object.'], ['DRM', 'Digital rights management: FairPlay, Widevine, PlayReady.'],
    ['Long tail', 'A few items get most views and many get almost none.'], ['Completion handler', 'Workers that update metadata after transcoding.'], ['Blob', 'Binary large object.'],
  ],
  revision: ['CDN streams. API servers do everything else.', 'Upload: storage, transcode, CDN, with metadata in parallel.', 'Pipeline: preprocessor, DAG scheduler, resource manager, workers, temporary storage, output.', 'Speed: GOP chunks, nearby centers, queues.', 'Safety: pre-signed URL, DRM, AES, watermark.', 'Cost: CDN only for popular videos.', 'Errors: retry if recoverable, otherwise stop.'],
  assignments: [
    { title: 'Resumable uploader', task: 'Split a file in the browser, upload the chunks in parallel, and resume after a page reload.', hint: 'Save the ids of finished chunks in localStorage.' },
    { title: 'Tiny DAG runner', task: 'Write a function that takes tasks with dependencies and runs each stage in parallel. Add retries.', hint: 'Start with tasks that have no unfinished dependencies.' },
  ],
  references: [
    ['YouTube by the numbers', 'https://www.omnicoreagency.com/youtube-statistics/'], ['YouTube Demographics', 'https://blog.hubspot.com/marketing/youtube-demographics'], ['CloudFront Pricing', 'https://aws.amazon.com/cloudfront/pricing/'],
    ['Netflix on AWS', 'https://aws.amazon.com/solutions/case-studies/netflix/'], ['Akamai', 'https://www.akamai.com/'], ['Binary large object', 'https://en.wikipedia.org/wiki/Binary_large_object'],
    ['Streaming Protocols', 'https://www.dacast.com/blog/streaming-protocols/'], ['SVE: Distributed Video Processing at Facebook Scale', 'https://www.cs.princeton.edu/~wlloyd/papers/sve-sosp17.pdf'],
    ['Weibo video processing architecture (in Chinese)', 'https://www.upyun.com/opentalk/399.html'], ['Azure: Delegate access with a shared access signature', 'https://docs.microsoft.com/en-us/rest/api/storageservices/delegate-access-with-shared-access-signature'],
    ['YouTube scalability talk', 'https://www.youtube.com/watch?v=w5WVu624fY8'], ['Characteristics of internet short video sharing', 'https://arxiv.org/pdf/0707.3670.pdf'], ['Content Popularity for Open Connect', 'https://netflixtechblog.com/content-popularity-for-open-connect-b86d56f613b'],
  ],
};

export default practice;
