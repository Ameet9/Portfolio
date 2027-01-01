import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'crawler-scope', q: '1 billion pages per month is about how many per second?', o: ['40', '400', '4,000', '40,000'], a: 1, why: '1,000,000,000 ÷ (30 × 86,400) ≈ 386, rounded to 400.' },
    { t: 'match', lesson: 'crawler-scope', q: 'Match each quality to its meaning.', pairs: [['Politeness', 'Limit requests per site'], ['Robustness', 'Survive bad pages and crashes'], ['Extensibility', 'Add content types easily'], ['Scalability', 'Crawl in parallel']], why: 'These four qualities shape the whole design.' },
    { t: 'mcq', lesson: 'crawler-components', q: 'Which component detects the same article at two different URLs?', o: ['URL Seen?', 'URL Filter', 'Content Seen?', 'DNS Resolver'], a: 2, why: 'It compares hashes of the content, not addresses.' },
    { t: 'order', lesson: 'crawler-components', q: 'Order these workflow steps.', items: ['HTML Downloader', 'Content Parser', 'Content Seen?', 'Link Extractor', 'URL Filter', 'URL Seen?'], why: 'New URLs then return to the frontier.' },
    { t: 'mcq', lesson: 'url-frontier', q: 'Which queues enforce politeness?', o: ['Front queues', 'Back queues', 'Both', 'Neither'], a: 1, why: 'Each back queue holds URLs of a single host.' },
    { t: 'tf', lesson: 'url-frontier', q: 'DFS is usually the best way to crawl the web.', a: false, why: 'The depth can be very large, so BFS is common.' },
    { t: 'blank', lesson: 'html-downloader', q: 'Sites use the file ___ to tell crawlers what they may download.', a: ['robots.txt', 'robots txt', '/robots.txt'], why: 'It is the Robots Exclusion Protocol.' },
    { t: 'scenario', lesson: 'html-downloader', q: 'CPU is idle but the crawl is slow, with threads waiting on name lookups. What helps most?', o: ['A bigger database', 'A DNS cache', 'More seed URLs', 'A shorter URL limit'], a: 1, why: 'DNS lookups take 10 to 200 ms and can block threads.' },
    { t: 'scenario', lesson: 'crawler-extensions', q: 'A site shows 40 million pages under ever deeper paths. What is it probably?', o: ['A popular site', 'A spider trap', 'A CDN', 'A robots.txt error'], a: 1, why: 'An unusually large number of pages is a typical sign.' },
  ],
  flashcards: [
    ['Seed URL', 'A starting point of the crawl.'], ['URL Frontier', 'Stores URLs waiting to be downloaded, with priority and politeness.'],
    ['Content Seen?', 'Detects duplicate content by hash.'], ['URL Seen?', 'Tracks URLs already visited or queued.'],
    ['Politeness', 'Not overloading one host. One page at a time with a delay.'], ['Front queues', 'Manage priority.'], ['Back queues', 'Manage politeness.'],
    ['Robots.txt', 'Rules for crawlers published by a site.'], ['Spider trap', 'A structure that causes an endless crawl.'], ['Dynamic rendering', 'Running a page’s scripts before parsing it.'],
  ],
  revision: ['Workflow: frontier, download, parse, dedupe content, extract links, filter, dedupe URLs, frontier.', 'Front queues for priority, back queues for politeness.', 'Respect and cache robots.txt.', 'Speed: distribute, cache DNS, stay near, short timeouts.', 'Watch for duplicates, traps and noise.'],
  assignments: [
    { title: 'Polite mini crawler', task: 'Crawl a site you own, up to 200 pages. Follow robots.txt, wait one second between requests to the same host, and store hashes to skip duplicates.', hint: 'Keep one queue per host and a map of the next allowed time.' },
  ],
  references: [
    ['US Library of Congress web archive', 'https://www.loc.gov/websites/'], ['EU Web Archive', 'http://data.europa.eu/webarchive'], ['Digimarc piracy intelligence'],
    ['Heydon and Najork, Mercator: A scalable, extensible web crawler (1999)'],
    ['Olston and Najork, Web Crawling', 'http://infolab.stanford.edu/~olston/publications/crawling_survey.pdf'],
    ['29% Of Sites Face Duplicate Content Issues', 'https://tinyurl.com/y6tmh55y'],
    ['Rabin, Fingerprinting by random polynomials (1981)'], ['Bloom, Space/time trade-offs in hash coding with allowable errors (1970)'],
    ['Patterson, Web Crawling slides', 'https://www.ics.uci.edu/~lopes/teaching/cs221W12/slides/Lecture05.pdf'],
    ['Page et al., The PageRank citation ranking (1998)'],
    ['Google Dynamic Rendering', 'https://developers.google.com/search/docs/guides/dynamic-rendering'],
    ['Urvoy et al., Tracking web spam with hidden style similarity (2006)'], ['Lee et al., IRLbot: Scaling to 6 billion pages and beyond (2008)'],
  ],
};

export default practice;
