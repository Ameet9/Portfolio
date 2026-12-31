import type { Question } from '../../data/book/types';

/** Match: chosen right side per left side. Order: item indexes in the chosen order. */
export type Answer = number | boolean | string | (number | null)[] | null;

const normal = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[.\s]+$/, '')
    .replace(/\s+/g, ' ');

/** Deterministic shuffle, so a question looks the same after a re-render. */
export function shuffledIndexes(length: number, seed: string): number[] {
  let h = 7;
  for (const c of seed) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  const list = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = (h >>> 8) % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  // Never start with the solution.
  if (length > 1 && list.every((v, i) => v === i)) list.push(list.shift()!);
  return list;
}

export function initialAnswer(question: Question): Answer {
  if (question.t === 'match') return question.pairs.map(() => null);
  if (question.t === 'order') return shuffledIndexes(question.items.length, question.q);
  return null;
}

export function isAnswered(question: Question, answer: Answer): boolean {
  if (question.t === 'match') return Array.isArray(answer) && answer.every((a) => a !== null);
  if (question.t === 'blank') return typeof answer === 'string' && answer.trim() !== '';
  return answer !== null;
}

export function isCorrect(question: Question, answer: Answer): boolean {
  switch (question.t) {
    case 'mcq':
    case 'scenario':
    case 'tf':
      return answer === question.a;
    case 'blank':
      return typeof answer === 'string' && question.a.some((a) => normal(a) === normal(answer));
    case 'match':
      // Compare text, because two left sides may share the same right side.
      return (
        Array.isArray(answer) &&
        answer.every((a, i) => a !== null && question.pairs[a][1] === question.pairs[i][1])
      );
    case 'order':
      return Array.isArray(answer) && answer.every((a, i) => a === i);
  }
}

export function solution(question: Question): string {
  switch (question.t) {
    case 'mcq':
    case 'scenario':
      return question.o[question.a];
    case 'tf':
      return question.a ? 'True' : 'False';
    case 'blank':
      return question.a[0];
    case 'match':
      return question.pairs.map(([a, b]) => `${a} → ${b}`).join('; ');
    case 'order':
      return question.items.join(' → ');
  }
}
