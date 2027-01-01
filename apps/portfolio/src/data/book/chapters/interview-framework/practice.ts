import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'order', lesson: 'step-1-scope', q: 'Put the four interview steps in order.', items: ['Understand the problem and scope', 'Propose a high-level design and get buy-in', 'Design deep dive', 'Wrap up'], why: 'Each step depends on agreement in the one before.' },
    { t: 'mcq', lesson: 'what-interviewers-want', q: 'Which behaviour is a red flag?', o: ['Asking for clarification', 'Adding components with no need for them', 'Thinking aloud', 'Changing a choice after feedback'], a: 1, why: 'Over-engineering ignores trade-offs and its costs compound.' },
    { t: 'tf', lesson: 'step-1-scope', q: 'Answering immediately, without questions, earns extra points.', a: false, why: 'It is a red flag. The interview is not a trivia contest.' },
    { t: 'scenario', lesson: 'step-2-high-level', q: 'You are designing a search engine. Should the full database schema be in step 2?', o: ['Yes, always', 'Probably not. It is too low level for such a broad problem', 'Only if you know SQL', 'Yes, before the scope questions'], a: 1, why: 'For very large problems it is too detailed. For a poker backend it would be fair.' },
    { t: 'mcq', lesson: 'step-3-deep-dive', q: 'What is a sensible deep dive for a URL shortener?', o: ['The logo', 'The hash function that creates short URLs', 'The office network', 'CSS animations'], a: 1, why: 'Converting long URLs to short ones is the heart of the system.' },
    { t: 'match', lesson: 'step-4-wrap-up', q: 'Match each step with its rough time in a 45-minute interview.', pairs: [['Scope', '3 to 10 min'], ['High-level design', '10 to 15 min'], ['Deep dive', '10 to 25 min'], ['Wrap up', '3 to 5 min']], why: 'The deep dive gets the largest share.' },
    { t: 'tf', lesson: 'step-4-wrap-up', q: 'If asked about weaknesses, say your design is complete and cannot be improved.', a: false, why: 'There is always something to improve. Naming it shows critical thinking.' },
  ],
  flashcards: [
    ['Step 1', 'Understand the problem and establish scope: 3 to 10 minutes.'],
    ['Step 2', 'Propose a high-level design and get buy-in: 10 to 15 minutes.'],
    ['Step 3', 'Deep dive into the critical components: 10 to 25 minutes.'],
    ['Step 4', 'Wrap up: 3 to 5 minutes.'],
    ['Over-engineering', 'Adding complexity without a matching need, ignoring trade-offs.'],
    ['Buy-in', 'The interviewer’s agreement with your high-level design before you go deeper.'],
  ],
  revision: [
    'Scope, high-level design, deep dive, wrap up.',
    'Ask about features, users, growth and the existing stack.',
    'Treat the interviewer as a teammate and think aloud.',
    'Deep dive where the interviewer points, or at the bottleneck.',
    'Never claim the design is perfect.',
  ],
  assignments: [
    { title: 'Mock interview', task: 'Ask a friend to say "design a parking app". Run all four steps in 45 minutes with a timer, and ask for feedback on communication only.', hint: 'Record it. Most people discover long silences.' },
    { title: 'Question bank', task: 'Write a reusable list of 15 scope questions grouped into features, scale, data, clients and non-functional needs.', hint: 'Test it on three different products and remove questions that never matter.' },
  ],
  references: [],
};

export default practice;
