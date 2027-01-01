import type { Practice } from '../../../book/types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'data-systems', q: 'Your app uses a database, a cache and a search index. Who normally keeps them in sync?', o: ['The operating system', 'The application code', 'The search index', 'The browser'], a: 1, why: 'The tools do not know about each other.' },
    { t: 'match', lesson: 'reliability', q: 'Match each term with its meaning.', pairs: [['Fault', 'One component deviates from its specification'], ['Failure', 'The system stops serving users'], ['Resilient', 'Copes with the faults it expects']], why: 'Good design keeps faults from becoming failures.' },
    { t: 'tf', lesson: 'reliability', q: 'Hardware faults are the leading cause of outages in large internet services.', a: false, why: 'In the study the book cites, operator configuration errors led. Hardware played a part in 10 to 25%.' },
    { t: 'mcq', lesson: 'describing-load', q: 'What was the main load problem for Twitter?', o: ['Storing 12,000 tweets per second', 'Fan-out to followers', 'The size of each tweet', 'Login traffic'], a: 1, why: 'Each tweet has to reach many timelines.' },
    { t: 'blank', lesson: 'describing-load', q: '4,600 tweets per second and 75 followers each give ___ thousand timeline writes per second.', a: ['345', '345k', '345,000'], why: '4,600 × 75 = 345,000.' },
    { t: 'mcq', lesson: 'describing-performance', q: 'p99 is 800 ms. What does that mean?', o: ['99% of requests take 800 ms', '1% of requests take 800 ms or longer', 'The mean is 800 ms', 'The slowest request took 800 ms'], a: 1, why: '99 of 100 requests are faster than the threshold.' },
    { t: 'scenario', lesson: 'describing-performance', q: 'You have a p99 for each of ten servers. How do you get the p99 of the service?', o: ['Average the ten values', 'Take the largest', 'Add the histograms and compute it again', 'Take the median of the ten'], a: 2, why: 'Averaging percentiles has no mathematical meaning.' },
    { t: 'tf', lesson: 'describing-performance', q: 'A load generator should wait for each response before sending the next request.', a: false, why: 'Waiting keeps the queues shorter than in reality and hides the problem.' },
    { t: 'mcq', lesson: 'coping-with-load', q: 'Which is usually hardest to spread over many machines?', o: ['Stateless web servers', 'Static files', 'A stateful database', 'A health check'], a: 2, why: 'Distributed state adds a lot of complexity.' },
    { t: 'match', lesson: 'maintainability', q: 'Match the principle with its benefit.', pairs: [['Operability', 'Easy to run'], ['Simplicity', 'Easy to understand'], ['Evolvability', 'Easy to change']], why: 'These are the three parts of maintainability.' },
  ],
  flashcards: [
    ['Reliability', 'Working correctly even when things go wrong.'],
    ['Fault', 'One component deviating from its specification.'],
    ['Failure', 'The whole system stops providing its service.'],
    ['Scalability', 'The ability to cope with increased load.'],
    ['Load parameter', 'A number that describes load, such as requests per second.'],
    ['Fan-out', 'How many other requests or writes one incoming request causes.'],
    ['Response time', 'What the client sees: service time plus network and queueing delays.'],
    ['Percentile', 'A threshold that the given share of requests beats. p50 is the median.'],
    ['Tail latency', 'High percentiles of response time, such as p99.'],
    ['Head-of-line blocking', 'Slow requests hold up the fast ones behind them.'],
    ['Shared-nothing', 'Scaling out over independent machines.'],
    ['Elastic', 'Adds resources automatically when load rises.'],
    ['Accidental complexity', 'Complexity that comes from the implementation, not the problem.'],
    ['Evolvability', 'How easily a system adapts to changing requirements.'],
  ],
  revision: [
    'Fault-tolerant systems keep faults from becoming failures.',
    'Hardware faults are random. Software faults are systematic. Human error leads.',
    'Describe load with parameters, and performance with percentiles.',
    'Fan-out on write for most users, on read for celebrities.',
    'Parallel calls are as slow as the slowest. Never average percentiles.',
    'Maintainable means operable, simple and evolvable.',
  ],
  assignments: [
    { title: 'Write an SLO', task: 'Choose one service you use or run. Write a service level objective with a median, a p99 and an availability target, and say how you would measure it on the client side.', hint: 'Model it on: median under 200 ms, p99 under 1 s, 99.9% of the time.' },
    { title: 'Describe your load', task: 'List the three load parameters that matter most for a chat app. Estimate each for 10,000 and for 10 million users, and mark what breaks first.', hint: 'Think about messages per second, connections open at once, and the largest group.' },
  ],
  references: [
    ['All references of this chapter, collected by the author', 'https://github.com/ept/ddia-references'],
    ['The Tail at Scale (Dean and Barroso)', 'https://research.google/pubs/the-tail-at-scale/'],
    ['Dynamo: Amazon’s Highly Available Key-value Store', 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf'],
    ['HdrHistogram', 'https://hdrhistogram.github.io/HdrHistogram/'],
    ['Principles of Chaos Engineering', 'https://principlesofchaos.org/'],
    ['Out of the Tar Pit (Moseley and Marks)'],
    ['Why Do Internet Services Fail, and What Can Be Done About It? (Oppenheimer and others)'],
  ],
};

export default practice;
