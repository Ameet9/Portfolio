import type { ChapterContent } from '../../types';

const lessons: ChapterContent['lessons'] = {
  'why-system-design': {
    concept: [
      'The book opens by calling system design the hardest type of technical interview. You are handed a broad, vague brief such as a news feed, a search engine or a chat system, and asked to produce an architecture. There is no fixed pattern to memorise and no single right answer.',
      'Companies keep using the format because it resembles real work. Engineers spend their days turning unclear problems into workable systems, explaining their thinking to other people, and improving a design once its limits show up. The interviewer watches how you do each of those things.',
      { ul: [
        'How you analyse a vague problem and break it into steps.',
        'How you explain ideas and discuss them with someone else.',
        'How you evaluate your own design and optimise it.',
      ] },
      'Conversations can go in different directions. One interviewer wants a broad architecture that touches every area, another picks one or two components and digs. In both cases the requirements, constraints and bottlenecks should be understood first, because they decide the direction.',
      'The book promises three things: a dependable strategy for these questions, solid knowledge of scalable building blocks, and many worked examples that apply the same step-by-step method. It stresses that regular practice is what makes the method stick.',
    ],
    easy: 'A system design interview is like being asked to plan a restaurant. Nobody expects you to cook every dish in an hour. They want to see you ask how many guests are coming, sketch the kitchen, spot where queues will form, and explain your choices.',
    hinglish: 'Socho dost ne bola "yaar, ek restaurant plan kar de". Tum seedha khana banana start nahi karoge. Pehle puchoge: kitne log aayenge, veg ya non-veg, budget kitna hai? System design interview bhi bilkul yahi hai. Answer se zyada tumhara sochne ka tareeka dekha jaata hai.',
    examples: {
      beginner: 'You are asked to design a to-do app. Before drawing anything, you ask whether lists are shared, whether it works offline, and how many people use it.',
      realWorld: 'Your team wants "faster search". A good engineer first finds out which searches are slow, for whom, and what fast enough means.',
      industry: 'Architecture review meetings at large companies follow the same shape: context, proposed design, trade-offs, risks and next steps.',
      situation: 'The interviewer says only "design Instagram" and goes quiet. That silence is an invitation to ask questions, not a sign to start drawing.',
    },
    use: {
      why: 'Coding rounds test whether you can build a part. Design rounds test whether you know which parts to build and how they fit.',
      where: 'Mid-level and senior software engineering interviews, and in day-to-day design documents.',
      when: 'Start preparing once you are comfortable building a basic web application with a database.',
      avoid: 'Do not memorise finished designs. A small change in requirements will break a memorised answer.',
      pros: ['Transfers directly to real design work', 'Rewards clear communication', 'Improves quickly with practice'],
      cons: ['No definite answer to check against', 'Broad list of topics', 'Depends partly on the interviewer’s interests'],
      mistakes: ['Drawing before asking questions', 'Staying silent while thinking', 'Claiming the design has no weaknesses'],
    },
    interview: [
      ['basic', 'What is a system design interview trying to measure?', 'Problem analysis, communication, trade-off reasoning and the ability to improve a design. The final diagram matters less than the path you took to it.'],
      ['intermediate', 'Why is there no single correct answer?', 'Because the best design depends on scale, budget, team skills, latency targets and consistency needs. Change one of these and a different design wins.'],
      ['scenario', 'The interviewer keeps steering you towards the database. What do you do?', 'Follow them. It signals the area they want to assess. Finish the thought you are on in one sentence, then go deeper on storage.'],
    ],
    key: ['Vague questions are intentional', 'Requirements and bottlenecks set the direction', 'Process and communication count more than the final picture', 'Practice the same method on many problems'],
  },
};

export default lessons;
