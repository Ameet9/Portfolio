import type { ChapterContent, Diagram, Practice } from './types';

/** Each chapter part is its own chunk, so a lesson only downloads its chapter. */
const lessonFiles = import.meta.glob<ChapterContent['lessons']>('./chapters/*/lessons.ts', {
  import: 'default',
});
const diagramFiles = import.meta.glob<Diagram[]>('./chapters/*/diagrams.ts', { import: 'default' });
const practiceFiles = import.meta.glob<Practice>('./chapters/*/practice.ts', { import: 'default' });

const cache = new Map<string, Promise<ChapterContent>>();

export function loadChapter(id: string): Promise<ChapterContent> {
  const cached = cache.get(id);
  if (cached) return cached;

  const path = `./chapters/${id}`;
  const promise = Promise.all([
    lessonFiles[`${path}/lessons.ts`](),
    diagramFiles[`${path}/diagrams.ts`](),
    practiceFiles[`${path}/practice.ts`](),
  ]).then(([lessons, diagrams, practice]) => ({ lessons, diagrams, practice }));

  // Do not cache a failed download, so that "Try again" can work.
  promise.catch(() => cache.delete(id));
  cache.set(id, promise);
  return promise;
}
