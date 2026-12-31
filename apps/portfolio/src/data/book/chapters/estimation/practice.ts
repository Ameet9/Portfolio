import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'match', lesson: 'power-of-two', q: 'Match each power of two with its unit.', pairs: [['2^10', 'Kilobyte'], ['2^20', 'Megabyte'], ['2^30', 'Gigabyte'], ['2^40', 'Terabyte']], why: 'Every ten powers of two is about a thousand times more.' },
    { t: 'mcq', lesson: 'power-of-two', q: 'About how much space do 2 billion records of 500 bytes need?', o: ['1 GB', '100 GB', '1 TB', '1 PB'], a: 2, why: '2 billion × 500 bytes = 1 trillion bytes, which is 1 TB.' },
    { t: 'order', lesson: 'latency-numbers', q: 'Order these from fastest to slowest.', items: ['L1 cache reference', 'Main memory reference', 'Round trip in one data center', 'Disk seek', 'California to Netherlands round trip'], why: '0.5 ns, 100 ns, 500 µs, 10 ms and 150 ms in the 2010 table.' },
    { t: 'tf', lesson: 'latency-numbers', q: 'It is worth compressing data before sending it across the internet.', a: true, why: 'Simple compression is fast compared with long-distance network transfer.' },
    { t: 'mcq', lesson: 'availability-numbers', q: 'Which availability allows about 5 minutes of downtime a year?', o: ['99%', '99.9%', '99.99%', '99.999%'], a: 3, why: 'Five nines allows 5.26 minutes a year.' },
    { t: 'blank', lesson: 'availability-numbers', q: 'The formal agreement that defines promised uptime is called an ___.', a: ['sla', 'service level agreement'], why: 'SLA stands for service level agreement.' },
    { t: 'scenario', lesson: 'estimate-qps-storage', q: '100 million daily users each upload one 200 KB photo. What is the daily storage?', o: ['200 GB', '2 TB', '20 TB', '200 TB'], a: 2, why: '100 million × 200 KB = 20 TB.' },
    { t: 'mcq', lesson: 'estimate-qps-storage', q: 'In the Twitter example, what is the average tweet QPS?', o: ['About 350', 'About 3,500', 'About 35,000', 'About 150 million'], a: 1, why: '150 million × 2 ÷ 86,400 ≈ 3,500.' },
  ],
  flashcards: [
    ['Back-of-the-envelope estimate', 'A rough calculation from assumptions and known numbers, used to judge a design.'],
    ['QPS', 'Queries per second. Daily requests divided by 86,400.'],
    ['Peak QPS', 'The highest expected rate, often estimated as twice the average.'],
    ['DAU / MAU', 'Daily / monthly active users.'],
    ['High availability', 'Running continuously for a desirably long period, measured in percent.'],
    ['SLA', 'Formal agreement on the uptime a service will deliver.'],
    ['Three nines', '99.9% availability: 8.77 hours of downtime a year.'],
    ['Disk seek', 'Moving the disk head to the data. About 10 ms in the 2010 numbers.'],
  ],
  revision: [
    '1 KB, MB, GB, TB, PB are 2^10, 2^20, 2^30, 2^40 and 2^50 bytes.',
    'Memory reference 100 ns, data center round trip 500 µs, disk seek 10 ms, intercontinental round trip 150 ms.',
    'A day has 86,400 seconds. Round to 100,000 for speed.',
    '99.9% is 8.77 hours a year, 99.99% is 52.6 minutes, 99.999% is 5.26 minutes.',
    'Round numbers, write down assumptions, label units.',
  ],
  assignments: [
    { title: 'Estimate WhatsApp', task: 'Assume 500 million daily users who each send 40 messages of 100 bytes. Estimate average QPS, peak QPS and storage for one year.', hint: '20 billion messages a day is about 230,000 per second and 2 TB a day.' },
    { title: 'Measure your own latency', task: 'Time a memory read, a local file read, a database query and a request to a server on another continent. Compare the ratios with the table.', hint: 'Repeat each many times and take the median.' },
  ],
  references: [
    ['Google Pro Tip: Use Back-Of-The-Envelope-Calculations To Choose The Best Design', 'http://highscalability.com/blog/2011/1/26/google-pro-tip-use-back-of-the-envelope-calculations-to-choo.html'],
    ['System design primer', 'https://github.com/donnemartin/system-design-primer'],
    ['Latency Numbers Every Programmer Should Know', 'https://colin-scott.github.io/personal_website/research/interactive_latency.html'],
    ['Amazon Compute Service Level Agreement', 'https://aws.amazon.com/compute/sla/'],
    ['Compute Engine Service Level Agreement', 'https://cloud.google.com/compute/sla'],
    ['SLA summary for Azure services', 'https://azure.microsoft.com/en-us/support/legal/sla/summary/'],
  ],
};

export default practice;
