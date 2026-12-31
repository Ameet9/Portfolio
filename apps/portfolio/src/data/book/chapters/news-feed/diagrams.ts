import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'feed-mock', figs: ['11-1'], title: 'What a news feed looks like',
    panels: [
      { title: 'Story 1', lines: ['Avatar, name and time', 'A few lines of text'] },
      { title: 'Story 2', lines: ['Avatar, name and time', 'Text with a video'] },
      { title: 'Story 3', lines: ['More stories load as you scroll'] },
    ],
    walk: ['The book shows a phone with a scrolling list. Each card is a story from someone you follow.'],
  },
  {
    kind: 'graph', id: 'feed-publish', figs: ['11-2'], title: 'Publishing a post',
    nodes: ['u|User|2,0|user', 'd|DNS|0,0|dns', 'l|Load balancer|2,1.1|lb', 'w|Web servers|2,2.2|server', 'p|Post service|0,3.4|svc', 'f|Fanout service|2,3.4|svc', 'n|Notification service|4,3.4|svc', 'pc|Post cache|0,4.6|cache', 'pd|Post DB|0,5.7|db', 'nc|News feed cache|2,4.6|cache'],
    edges: ['u>d||1', 'u>l|POST /v1/me/feed|1', 'l>w||1', 'w>p||2', 'p>pc||2', 'pc>pd||2', 'w>f||3', 'f>nc||3', 'w>n||4'],
    walk: ['The user sends the post through the load balancer to a web server.', 'The post service saves it in cache and database.', 'The fanout service adds it to friends’ feeds.', 'The notification service informs friends.'],
  },
  {
    kind: 'graph', id: 'feed-build', figs: ['11-3'], title: 'Reading the feed',
    nodes: ['u|User|2,0|user', 'd|DNS|0,0|dns', 'l|Load balancer|2,1.1|lb', 'w|Web servers|2,2.2|server', 's|News feed service|2,3.3|svc', 'c|News feed cache|2,4.4|cache'],
    edges: ['u>d||1', 'u>l|GET /v1/me/feed|1', 'l>w||1', 'w>s||2', 's>c||3'],
    walk: ['The request reaches a web server.', 'It is routed to the news feed service.', 'The service reads the feed ids from the cache.'],
  },
  {
    kind: 'graph', id: 'feed-publish-deep', figs: ['11-4'], title: 'Publishing in detail',
    nodes: ['u|User|2,0|user', 'd|DNS|0,0|dns', 'l|Load balancer|2,1.1|lb', 'w|Web servers|2,2.2|server|With authentication and rate limiting.', 'p|Post service|0,2.2|svc', 'pc|Post cache|0,3.4|cache', 'pd|Post DB|0,4.6|db', 'n|Notification service|4.2,2.2|svc', 'f|Fanout service|2,3.4|svc', 'g|Graph DB|4.2,3.4|db|Stores friend relationships.', 'uc|User cache|4.2,4.6|cache', 'ud|User DB|5.8,4.6|db', 'q|Message queue|2,4.6|queue', 'fw|Fanout workers|2,5.8|worker', 'nc|News feed cache|2,7|cache'],
    edges: ['u>d||', 'u>l|POST /v1/me/feed|', 'l>w||', 'w>p||', 'p>pc||', 'pc>pd||', 'w>n||', 'w>f||', 'f>g|friend ids|1', 'f>uc|friends data|2', 'uc>ud||2', 'f>q||3', 'q>fw||4', 'fw>nc||5'],
    walk: ['Get the friend ids from the graph database.', 'Get the friends’ data from the user cache and filter by settings.', 'Send the friend list and new post id to the queue.', 'Fanout workers take the data from the queue.', 'They store <post_id, user_id> in the news feed cache.'],
  },
  {
    kind: 'panels', id: 'fanout-compare', figs: [], title: 'Push and pull side by side',
    panels: [
      { title: 'Fanout on write (push)', tone: 'info', lines: ['+ Feeds update in real time', '+ Reading is fast', '− Slow with many friends (hotkey problem)', '− Wasted work for inactive users'] },
      { title: 'Fanout on read (pull)', tone: 'info', lines: ['+ No waste for inactive users', '+ No hotkey problem', '− Reading is slow'] },
      { title: 'Hybrid (chosen)', tone: 'good', lines: ['Push for most users', 'Pull for celebrities and users with many followers'] },
    ],
    walk: ['Compare the three and note that the hybrid takes the good side of each.'],
  },
  {
    kind: 'graph', id: 'fanout-service', figs: ['11-5'], title: 'How the fanout service works',
    nodes: ['f|Fanout service|0,0|svc', 'g|Graph DB|3,0|db|Suited to friend relationships and recommendations.', 'uc|User cache|3,1.4|cache', 'ud|User DB|4.8,1.4|db', 'q|Message queue|0,1.4|queue', 'w|Fanout workers|0,2.7|worker', 'c|News feed cache|0,4|cache|A <post_id, user_id> table.'],
    edges: ['f>g|get friend ids|1', 'f>uc|get friends data|2', 'uc>ud||2', 'f>q||3', 'q>w||4', 'w>c||5'],
    walk: ['Fetch friend ids from the graph database.', 'Get friend info from the user cache. Remove people based on mute and sharing settings.', 'Send the friend list and the new post id to the queue.', 'Workers take the data from the queue.', 'They store <post_id, user_id> in the feed cache.'],
  },
  {
    kind: 'graph', id: 'feed-retrieval', figs: ['11-7'], title: 'Retrieving the feed in detail',
    nodes: ['u|User|2,0|user', 'd|DNS|0,0|dns', 'cdn|CDN|4.4,0|cdn|Images and videos.', 'l|Load balancer|1.2,1.2|lb', 'w|Web servers|2,2.4|server|With authentication and rate limiting.', 's|News feed service|2,3.6|svc', 'nc|News feed cache|2,4.9|cache', 'uc|User cache|4.2,3.6|cache', 'ud|User DB|5.8,3.6|db', 'pc|Post cache|4.2,4.9|cache', 'pd|Post DB|5.8,4.9|db'],
    edges: ['u>d||', 'u>cdn||', 'u>l|GET /v1/me/feed|1', 'l>w||2', 'w>s||3', 's>nc||4', 's>uc||5', 's>pc||5', 'uc>ud||5', 'pc>pd||5', 'w>u|JSON|6'],
    walk: ['The user requests the feed.', 'The load balancer picks a web server.', 'The web server calls the news feed service.', 'The service gets a list of post ids from the news feed cache.', 'It gets full user and post objects from their caches and builds the hydrated feed.', 'The feed returns to the client as JSON.'],
  },
  {
    kind: 'panels', id: 'cache-layers', figs: ['11-8'], title: 'Five cache layers',
    panels: [
      { title: 'News Feed', lines: ['news feed'] },
      { title: 'Content', lines: ['hot cache', 'normal'] },
      { title: 'Social Graph', lines: ['follower', 'following'] },
      { title: 'Action', lines: ['liked', 'replied', 'others'] },
      { title: 'Counters', lines: ['like counter', 'reply counter', 'other counters'] },
    ],
    walk: ['Every layer holds data that changes at its own pace, so each can be sized and expired separately.'],
  },
];

export default diagrams;
