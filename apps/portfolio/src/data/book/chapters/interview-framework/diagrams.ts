import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'feed-publish-simple', figs: ['3-1'], title: 'Feed publishing at a high level',
    nodes: ['u|Browser or app|1.5,0|user', 'd|DNS|0,0|dns', 'l|Load balancer|1.5,1.1|lb', 'w|Web servers|1.5,2.2|server', 'p|Post service|0,3.4|svc', 'f|Fanout service|1.5,3.4|svc|Pushes the new post to friends’ feeds.', 'n|Notification service|3,3.4|svc', 'pc|Post cache|0,4.6|cache', 'nc|News feed cache|1.5,4.6|cache', 'pb|Post DB|0,5.8|db'],
    edges: ['u>d||', 'u>l|POST /v1/me/feed|1', 'l>w||2', 'w>p||3', 'w>f||3', 'w>n||3', 'p>pc||4', 'pc>pb||4', 'f>nc||4'],
    walk: ['The user publishes a post with its content and an auth token.', 'The load balancer forwards the request to a web server.', 'The web server calls the post, fanout and notification services.', 'The post is stored, and friends’ feeds are updated in the cache.'],
  },
  {
    kind: 'graph', id: 'feed-build-simple', figs: ['3-2'], title: 'News feed building at a high level',
    nodes: ['u|Browser or app|1.5,0|user', 'd|DNS|0,0|dns', 'l|Load balancer|1.5,1.1|lb', 'w|Web servers|1.5,2.2|server', 's|News feed service|1.5,3.3|svc', 'c|News feed cache|1.5,4.4|cache'],
    edges: ['u>d||', 'u>l|GET /v1/me/feed|1', 'l>w||2', 'w>s||3', 's>c||4'],
    walk: ['The user asks for their feed.', 'The load balancer picks a web server.', 'The web server calls the news feed service.', 'The service reads the prepared feed from the cache.'],
  },
  {
    kind: 'graph', id: 'feed-publish-detail', figs: ['3-3'], title: 'Feed publishing in detail',
    nodes: ['u|Browser or app|1.5,0|user', 'l|Load balancer|1.5,1|lb', 'w|Web servers|1.5,2|server|Also handle authentication and rate limiting.', 'p|Post service|0,2|svc', 'n|Notification service|3.2,2|svc', 'pc|Post cache|0,3.2|cache', 'pb|Post DB|0,4.4|db', 'f|Fanout service|1.5,3.2|svc', 'g|Graph DB|3.4,3.2|db|Stores who is friends with whom.', 'uc|User cache|3.4,4.4|cache', 'ub|User DB|5,4.4|db', 'q|Message queue|1.5,4.6|queue', 'k|Fanout workers|1.5,5.8|worker', 'nc|News feed cache|3.4,5.8|cache'],
    edges: ['u>l||', 'l>w||', 'w>p||', 'w>n||', 'p>pc||', 'pc>pb||', 'w>f||', 'f>g|get friend ids|1', 'f>uc|get friends data|2', 'uc>ub||2', 'f>q||3', 'q>k||4', 'k>nc||5'],
    walk: ['Fetch friend ids from the graph database.', 'Get friends’ data from the user cache.', 'Send the friend list and post id to the queue.', 'Workers read from the queue.', 'Workers update the news feed cache.'],
  },
  {
    kind: 'graph', id: 'feed-retrieve-detail', figs: ['3-4'], title: 'News feed retrieval in detail',
    nodes: ['u|Browser or app|1.2,0|user', 'n|CDN|3,0|cdn|Serves images and videos.', 'l|Load balancer|1.2,1.1|lb', 'w|Web servers|1.2,2.3|server|Also handle authentication and rate limiting.', 's|News feed service|1.2,3.5|svc', 'c|News feed cache|1.2,4.8|cache', 'uc|User cache|3,3.5|cache', 'ub|User DB|4.6,3.5|db', 'pc|Post cache|3,4.8|cache', 'pb|Post DB|4.6,4.8|db'],
    edges: ['u>n|media|', 'u>l|/v1/me/feed|1', 'l>w||2', 'w>s||3', 's>c|post ids|4', 's>uc|users|5', 's>pc|posts|5', 'uc>ub||5', 'pc>pb||5'],
    walk: ['The user requests the feed.', 'The load balancer forwards it.', 'The web server calls the news feed service.', 'The service gets post ids from the feed cache.', 'It fills in user and post details from their caches.', 'The complete feed is returned to the client as JSON.'],
  },
  {
    kind: 'graph', id: 'four-steps', figs: [], title: 'The four steps',
    nodes: ['a|1. Scope|0,0|start|3 to 10 minutes. Ask questions and write down assumptions.', 'b|2. High level|1.5,0|svc|10 to 15 minutes. Draw the blueprint and get agreement.', 'c|3. Deep dive|3,0|svc|10 to 25 minutes. Detail the critical components.', 'd|4. Wrap up|4.5,0|start|3 to 5 minutes. Recap, bottlenecks and next steps.'],
    edges: ['a>b|agreed|1', 'b>c|buy-in|2', 'c>d||3'],
    walk: ['Move on when the scope is clear.', 'Move on when the interviewer accepts the blueprint.', 'Leave a few minutes to close well.'],
  },
];

export default diagrams;
