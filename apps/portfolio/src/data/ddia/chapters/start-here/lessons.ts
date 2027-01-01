import type { ChapterContent } from '../../../book/types';

const lessons: ChapterContent['lessons'] = {
  'what-data-intensive-means': {
    concept: [
      'The cover pages and the table of contents list three parts and twelve chapters. The preface then explains why the book exists.',
      { h: 'Why data systems changed' },
      'In about ten years, databases and distributed systems changed a lot. The preface names these forces:',
      { ul: ['Large internet companies had data volumes and traffic that forced them to build new tools.', 'Businesses want short development cycles, cheap experiments and flexible data models.', 'Free and open source software became the first choice in many places.', 'CPU clock speeds have almost stopped rising, while core counts and network speeds grow. Parallel work is the way forward.', 'Cloud services let even a small team run machines in several regions.', 'People expect services to be up all the time.'] },
      { h: 'Data-intensive and compute-intensive' },
      'An application is **data-intensive** when its main challenge is data: how much there is, how complex it is, or how fast it changes. It is **compute-intensive** when CPU cycles are the bottleneck.',
      { fig: 'intensive' },
      'New words such as NoSQL and Big Data show enthusiasm, but engineers need exact ideas. Tools change quickly, while the principles behind them last. The book teaches those principles by looking inside real systems: how they work, why they work that way, and which questions to ask.',
      { h: 'Who should read it' },
      { ul: ['Software engineers, architects and technical managers who like to code and have to choose tools.', 'People who need systems that scale, stay available and remain easy to maintain.', 'Anyone curious about what happens inside big websites.'] },
      'You should know some SQL and have built a web application or network service. Your programming language does not matter.',
      'People often say "you are not Google, just use a relational database". That is partly right: building for scale you do not need is premature optimisation. But each tool has strengths, and relational databases are not the answer to every problem.',
    ],
    easy: 'Some jobs are hard because the sums are hard. Others are hard because the pile of paper is huge and keeps growing. This book is about the pile of paper.',
    hinglish: 'Ek student 1 mushkil maths problem solve kar raha hai: compute-intensive. Doosra banda poore school ki 50,000 answer sheets sambhal raha hai, aur har minute nayi aa rahi hain: data-intensive. Zyada tar apps doosre wale bande jaisi hain. Dimaag nahi, almari chhoti pad jaati hai!',
    examples: {
      beginner: 'A to-do app with a million users mostly stores, finds and sends small pieces of data.',
      realWorld: 'A food delivery app joins orders, menus, locations and payments. Each calculation is simple, but there is a lot of data and it changes all the time.',
      industry: 'LinkedIn built Kafka, and Amazon built Dynamo, because existing tools could not handle their data.',
      situation: 'Your page is slow. Before buying faster CPUs, measure. Most of the time it is waiting for a database or the network.',
    },
    use: {
      why: 'If you know your real bottleneck, you spend effort in the right place.',
      where: 'Web backends, analytics, mobile services, internal business systems.',
      when: 'At the start of a design, and again when growth changes the problem.',
      avoid: 'Video rendering, training models and simulations are often compute-intensive, so other advice applies.',
      pros: ['Principles outlast individual tools', 'You can judge marketing claims'],
      cons: ['It takes longer than copying a popular stack'],
      mistakes: ['Choosing a tool because its name is popular', 'Building for huge scale on day one'],
    },
    interview: [
      ['basic', 'What is a data-intensive application?', 'One whose main difficulty is the amount, complexity or rate of change of data, not CPU power.'],
      ['intermediate', 'Why did so many new databases appear after 2005?', 'Web companies needed more scale, teams wanted flexible schemas and quick releases, open source spread, and hardware moved towards many cores and many machines.'],
      ['scenario', 'A startup with 200 users wants a 12-node cluster. What do you say?', 'Start with one relational database and backups. Write down the load that would force a change, and revisit it then. Early scaling costs time and fixes a design before the product is known.'],
      ['practical', 'How do you check whether a service is limited by CPU or by data?', 'Compare CPU use with time spent waiting for disk, network and the database in a profile or trace. Low CPU with long waits means data access is the limit.'],
    ],
    key: ['Data-intensive: amount, complexity and rate of change', 'Principles last longer than products', 'Do not scale before you need to', 'No single tool fits every job'],
  },
  'map-of-the-book': {
    concept: [
      { h: 'What is in and out of scope' },
      { ul: ['**In**: principles, trade-offs and design decisions behind data systems.', '**Out**: step-by-step installation guides and API manuals. Product documentation covers those.', '**Out**: deployment, operations, security and management. They deserve their own books.', 'The author avoids the term Big Data, and prefers clear pairs such as single-node or distributed, and online or offline (batch).', 'There is a preference for open source, because anyone can read and run the code, and it reduces lock-in to one vendor.'] },
      { h: 'Three parts' },
      { fig: 'book-parts' },
      { table: { caption: 'What each chapter answers', head: ['Chapter', 'Main question'], rows: [
        ['1', 'What are reliability, scalability and maintainability?'], ['2', 'Which data model and query language fit the problem?'], ['3', 'How does a storage engine arrange data on disk?'], ['4', 'How do you encode data and change its format over time?'],
        ['5', 'How do you keep copies on several machines?'], ['6', 'How do you split data between machines?'], ['7', 'What do transactions protect you from?'], ['8', 'What goes wrong in distributed systems?'], ['9', 'How can nodes agree?'],
        ['10', 'How do you process a large fixed data set?'], ['11', 'How do you process events that never stop?'], ['12', 'How do all the pieces form one good application?'],
      ] } },
      { h: 'Part I in one paragraph' },
      'The first four chapters hold for every data system, on one machine or many: vocabulary and goals, data models, storage engines and encodings. A different storage engine can change performance a lot, and encodings matter most when application requirements change and schemas have to follow.',
      { h: 'References and thanks' },
      'The book summarises ideas from more than 800 papers, talks, blog posts and bug reports. Each chapter ends with a reference list, and the author keeps working links at `github.com/ept/ddia-references`. The preface also gives the publisher’s contact details, describes O’Reilly’s Safari library, and thanks the reviewers, the editors and the illustrators who drew the chapter maps.',
      { note: 'This course follows the first edition from March 2017. Products have changed since then, so lessons add a note where that matters.' },
    ],
    easy: 'First learn how one shelf works. Then learn how to spread the shelves over many rooms. Then learn how to turn what is on them into something new.',
    hinglish: 'Kitaab teen season ki web series hai. Season 1: ek machine ki kahani. Season 2: bahut saari machines, aur unke jhagde (network gaya, clock galat). Season 3: saari machines milke data se naya data banati hain. Season 1 skip karke seedha Season 2 dekhoge toh kuch samajh nahi aayega!',
    examples: {
      beginner: 'Your first app uses only Part I: pick a model, a database and JSON.',
      realWorld: 'When you add a read replica you step into Part II.',
      industry: 'A company that feeds a search index and a warehouse from its main database is doing Part III every day.',
      situation: 'You have two weeks before an interview. Read chapters 1, 3, 5, 6 and 7 first, then 9, and use the revision page for the rest.',
    },
    use: {
      why: 'Knowing the structure helps you find the right chapter when a problem appears at work.',
      where: 'Use it as a study plan and as a reference.',
      when: 'Before chapter 1, and whenever you feel lost.',
      avoid: 'If you only need a command for a product, read its manual.',
      pros: ['Chapters build on each other', 'Each part also works as a reference'],
      cons: ['Chapters 8 and 9 are hard without chapters 5 to 7'],
      mistakes: ['Skipping chapter 1 because it looks easy', 'Memorising product names'],
    },
    interview: [
      ['basic', 'What is the difference between online and offline processing?', 'Online systems answer a waiting user. Offline, or batch, systems process a lot of data without anyone waiting.'],
      ['intermediate', 'What is derived data?', 'Data that is computed from other data, such as a cache, an index or a report. You can build it again from the source.'],
      ['scenario', 'A teammate asks which chapter explains why a user does not see their own comment.', 'Chapter 5, replication lag. The read probably went to a follower that is behind the leader.'],
    ],
    key: ['Part I: foundations on any machine', 'Part II: distributed data', 'Part III: derived data', 'Principles and trade-offs, not manuals'],
  },
};

export default lessons;
