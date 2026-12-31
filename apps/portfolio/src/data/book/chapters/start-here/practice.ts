import type { Practice } from '../../types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'why-system-design', q: 'What should happen first when you receive a vague design question?', o: ['Draw the database schema', 'Clarify requirements and constraints', 'Pick a cloud provider', 'Estimate the server bill'], a: 1, why: 'Requirements, constraints and bottlenecks decide the direction of the whole discussion.' },
    { t: 'tf', lesson: 'why-system-design', q: 'Every system design question has one correct architecture that the interviewer expects.', a: false, why: 'The questions are open-ended. Several designs can be reasonable if you can justify them.' },
  ],
  flashcards: [
    ['System design interview', 'An open-ended discussion where you turn a vague product idea into a justified architecture.'],
    ['Constraint', 'A limit the design must respect, such as traffic, latency, cost or team size.'],
    ['Bottleneck', 'The component that limits the performance or capacity of the whole system.'],
  ],
  revision: ['The process matters more than the final diagram.', 'Ask about requirements, constraints and bottlenecks before designing.', 'Follow the interviewer’s hints about where to go deep.'],
  assignments: [
    { title: 'Turn vagueness into questions', task: 'Pick any app on your phone. Write ten questions you would ask before designing its backend.', hint: 'Cover features, users, scale, data size, latency, consistency and clients.' },
  ],
  references: [],
};

export default practice;
