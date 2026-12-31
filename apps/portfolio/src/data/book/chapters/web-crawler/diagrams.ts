import type { Diagram } from '../../types';

const diagrams: Diagram[] = [
  {
    kind: 'graph', id: 'crawl-example', figs: ['9-1'], title: 'Following links from a few start pages',
    nodes: ['s|Start page|0,2|start|Links to a.com, b.com and c.com.', 'a|a.com|1.8,0.6|plain|Links to lime, peach and mango.', 'b|b.com|1.8,2.2|plain|Links to banana.', 'c|c.com|1.8,3.6|plain|Links to orange and plum.', 'l|lime.com|3.8,0|plain', 'p|peach.com|3.8,0.8|plain', 'm|mango.com|3.8,1.6|plain', 'n|banana.com|3.8,2.4|plain', 'o|orange.com|3.8,3.2|plain', 'q|plum.com|3.8,4|plain'],
    edges: ['s>a||1', 's>b||1', 's>c||1', 'a>l||2', 'a>p||2', 'a>m||2', 'b>n||2', 'c>o||2', 'c>q||2'],
    walk: ['Download the start page and find three links.', 'Download those pages and find six more. The process repeats.'],
  },
  {
    kind: 'graph', id: 'crawler-workflow', figs: ['9-2', '9-4'], title: 'Crawler design and workflow',
    nodes: ['s|Seed URLs|0,1.2|start|Starting points of the crawl.', 'f|URL Frontier|1.4,1.2|queue|URLs waiting to be downloaded.', 'h|HTML Downloader|2.9,1.2|worker', 'd|DNS Resolver|2.9,0|dns', 'p|Content Parser|4.3,1.2|svc|Checks that pages are valid.', 'c|Content Seen?|5.7,1.2|decision|Compares content hashes.', 'cs|Content Storage|5.7,0|store', 'l|Link Extractor|5.7,2.4|svc', 'uf|URL Filter|4.3,3.4|svc', 'us|URL Seen?|2.9,3.4|decision|A Bloom filter or hash table.', 'st|URL Storage|2.9,4.6|store'],
    edges: ['s>f||1', 'f>h||2', 'h>d||3', 'h>p||4', 'p>c||5', 'c=cs||6', 'c>l||7', 'l>uf||8', 'uf>us||9', 'us=st||10', 'us>f||11'],
    walk: ['Add the seed URLs to the frontier.', 'The downloader takes URLs from the frontier.', 'It gets IP addresses from the DNS resolver and starts downloading.', 'The parser checks whether pages are malformed.', 'Valid content goes to Content Seen?.', 'If the content is already stored, the page is discarded. If not, it goes on.', 'The link extractor finds the links.', 'The links go to the URL filter.', 'Links that pass go to URL Seen?.', 'If a URL is already in storage, nothing more happens.', 'If not, it is added to the frontier.'],
  },
  {
    kind: 'panels', id: 'link-extraction', figs: ['9-3'], title: 'From relative paths to absolute URLs',
    panels: [
      { title: 'In the page', lines: ['/wiki/Cong_Weixi', '/wiki/Kay_Hagan', '/wiki/Vladimir_Bukovsky', '/wiki/John_Conyers'] },
      { title: 'Extracted', tone: 'good', lines: ['https://en.wikipedia.org/wiki/Cong_Weixi', 'https://en.wikipedia.org/wiki/Kay_Hagan', 'https://en.wikipedia.org/wiki/Vladimir_Bukovsky', 'https://en.wikipedia.org/wiki/John_Conyers'] },
    ],
    walk: ['The href values are relative, so the site prefix is added in front.'],
  },
  {
    kind: 'graph', id: 'bfs-same-host', figs: ['9-5'], title: 'Most links stay on the same host',
    nodes: ['w|wikipedia.com|0,2|start', 'a|/page1|1.8,0.5|plain', 'b|/page2|1.8,2|plain', 'n|/pageN|1.8,3.5|plain', 'a1|/page1/1|3.6,0|plain', 'a2|/page1/2|3.6,0.8|plain', 'b1|/page2/1|3.6,1.6|plain', 'b2|/page2/2|3.6,2.4|plain', 'n1|/pageN/1|3.6,3.2|plain', 'n2|/pageN/N|3.6,4|plain'],
    edges: ['w>a||1', 'w>b||1', 'w>n||1', 'a>a1||2', 'a>a2||2', 'b>b1||2', 'b>b2||2', 'n>n1||2', 'n>n2||2'],
    walk: ['Links on wikipedia.com lead to other wikipedia.com pages.', 'So do their links. Fetching them in parallel would flood one host.'],
  },
  {
    kind: 'graph', id: 'politeness-queues', figs: ['9-6'], title: 'Back queues: one host per queue',
    nodes: ['r|Queue router|1.6,0|svc', 'm|Mapping table|3.8,0|db|Which host belongs to which queue.', 'a|b1|0,1.2|queue', 'b|b2|1.6,1.2|queue', 'n|bn|3.2,1.2|queue', 's|Queue selector|1.6,2.4|svc', 'w1|Worker thread 1|0,3.6|worker', 'w2|Worker thread 2|1.6,3.6|worker', 'w3|Worker thread N|3.2,3.6|worker'],
    edges: ['r>m||1', 'r>a||2', 'r>b||2', 'r>n||2', 'a>s||3', 'b>s||3', 'n>s||3', 's>w1||4', 's>w2||4', 's>w3||4'],
    walk: ['The router looks up the host in the mapping table.', 'It puts the URL in that host’s queue.', 'The selector connects queues to workers.', 'Each worker downloads one page at a time from its host, with an optional delay.'],
  },
  {
    kind: 'graph', id: 'priority-queues', figs: ['9-7'], title: 'Front queues: priority',
    nodes: ['i|Input URLs|1.6,0|start', 'p|Prioritizer|1.6,1.1|svc|Scores URLs by PageRank, traffic, update frequency and so on.', 'a|f1|0,2.3|queue', 'b|f2|1.6,2.3|queue', 'n|fn|3.2,2.3|queue', 's|Queue selector|1.6,3.5|svc|Random, but biased to high priority.', 'o|Output URLs|1.6,4.6|start'],
    edges: ['i>p||1', 'p>a||2', 'p>b||2', 'p>n||2', 'a>s||3', 'b>s||3', 'n>s||3', 's>o||4'],
    walk: ['URLs arrive.', 'The prioritizer computes a priority and picks a queue.', 'The selector picks a queue at random, with a bias towards high priority.', 'The URL goes on to the politeness stage.'],
  },
  {
    kind: 'graph', id: 'frontier-full', figs: ['9-8'], title: 'The complete URL frontier',
    nodes: ['i|Input URLs|0,1.4|start', 'p|Prioritizer|1.1,1.4|svc', 'f1|f1|2.1,0.4|queue', 'f2|f2|2.1,1.4|queue', 'fn|fn|2.1,2.4|queue', 'fs|Front selector|3.2,1.4|svc', 'r|Back router|4.4,1.4|svc', 'm|Mapping table|4.4,0|db', 'b1|b1|5.4,0.4|queue', 'b2|b2|5.4,1.4|queue', 'bn|bn|5.4,2.4|queue', 'bs|Back selector|6.5,1.4|svc', 'w|Worker threads|7.7,1.4|worker'],
    edges: ['i>p||1', 'p>f1||1', 'p>f2||1', 'p>fn||1', 'f1>fs||2', 'f2>fs||2', 'fn>fs||2', 'fs>r||2', 'r>m||3', 'r>b1||3', 'r>b2||3', 'r>bn||3', 'b1>bs||4', 'b2>bs||4', 'bn>bs||4', 'bs>w||4'],
    groups: ['Priority|2.1,0.4,2.1,2.4', 'Politeness|5.4,0.4,5.4,2.4'],
    walk: ['The prioritizer sorts URLs into the front queues.', 'The front selector chooses the next URL, favouring high priority.', 'The back router places it in the queue of its host.', 'The back selector hands each queue to one worker thread.'],
  },
  {
    kind: 'graph', id: 'distributed-crawl', figs: ['9-9'], title: 'Distributed downloaders',
    nodes: ['f|URL Frontier|0,1.4|queue', 'a|HTML Downloader 1|2.8,0|worker', 'b|HTML Downloader 2|2.8,1.4|worker', 'c|HTML Downloader N|2.8,2.8|worker'],
    edges: ['f>a|distribute URLs|1', 'f>b|distribute URLs|1', 'f>c|distribute URLs|1'],
    walk: ['The URL space is partitioned, so each downloader handles its own part.'],
  },
  {
    kind: 'graph', id: 'crawler-plugins', figs: ['9-10'], title: 'Plugging in extension modules',
    nodes: ['s|Seed URLs|0,0|start', 'f|URL Frontier|1.3,0|queue', 'h|HTML Downloader|2.7,0|worker', 'd|DNS Resolver|2.7,1.1|dns', 'p|Content Parser|4.1,0|svc', 'c|Content Seen?|5.5,0|decision', 'cs|Content Storage|6.9,0|store', 'png|PNG Downloader|4.1,1.4|good|New module: downloads PNG files.', 'l|Link Extractor|5.5,1.4|svc', 'wm|Web Monitor|6.9,1.4|good|New module: finds copyright and trademark violations.', 'uf|URL Filter|5.5,2.6|svc', 'us|URL Seen?|3.9,2.6|decision', 'st|URL Storage|3.9,3.7|store'],
    edges: ['s>f||1', 'f>h||1', 'h>d||1', 'h>p||1', 'p>c||1', 'c=cs||1', 'c>png||2', 'c>l||2', 'c>wm||2', 'l>uf||3', 'uf>us||3', 'us=st||3', 'us>f||3'],
    groups: ['Extension modules|4.1,1.4,6.9,1.4'],
    walk: ['The first part of the pipeline does not change.', 'New modules receive content next to the link extractor.', 'The rest of the URL loop also stays the same.'],
  },
];

export default diagrams;
