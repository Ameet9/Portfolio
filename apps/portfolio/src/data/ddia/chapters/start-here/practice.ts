import type { Practice } from '../../../book/types';

const practice: Practice = {
  quiz: [
    { t: 'mcq', lesson: 'what-data-intensive-means', q: 'What makes an application data-intensive?', o: ['It needs a fast CPU', 'The amount, complexity or speed of change of its data is the main challenge', 'It uses a NoSQL database', 'It has more than a million users'], a: 1, why: 'The bottleneck is data, not calculation.' },
    { t: 'tf', lesson: 'what-data-intensive-means', q: 'Building for scale that you do not need can lock you into an inflexible design.', a: true, why: 'The preface calls it a form of premature optimisation.' },
    { t: 'match', lesson: 'map-of-the-book', q: 'Match each part with its topic.', pairs: [['Part I', 'Foundations of data systems'], ['Part II', 'Distributed data'], ['Part III', 'Derived data']], why: 'The parts go from one machine, to many machines, to many systems.' },
    { t: 'scenario', lesson: 'map-of-the-book', q: 'You want to install PostgreSQL. Is this book the right place?', o: ['Yes, in chapter 3', 'No, product documentation covers that', 'Yes, in chapter 7', 'Only the glossary'], a: 1, why: 'The book explains principles and trade-offs, not installation.' },
  ],
  flashcards: [
    ['Data-intensive', 'Data amount, complexity or speed of change is the main challenge.'],
    ['Compute-intensive', 'CPU cycles are the bottleneck.'],
    ['Derived data', 'Data that can be recreated from another source.'],
    ['Online system', 'Answers requests while a user or client waits.'],
    ['Offline (batch) system', 'Processes a large input with nobody waiting.'],
  ],
  revision: ['Most applications are limited by data, not by CPU.', 'Principles outlast products.', 'Part I: foundations. Part II: distribution. Part III: derivation.'],
  assignments: [
    { title: 'Name the bottleneck', task: 'Pick three apps you use. For each, decide whether it is data-intensive or compute-intensive and write one sentence of evidence.', hint: 'Ask what happens with ten times more users, and with ten times more data per user.' },
  ],
  references: [
    ['Up-to-date links for all of the book’s references', 'https://github.com/ept/ddia-references'],
    ['The book’s website', 'https://dataintensive.net/'],
  ],
};

export default practice;
