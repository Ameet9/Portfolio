import { bookAssets } from './assets';
import { xuIndex } from './course';
import { chapterLoader, type Course } from './define';
import { labs } from './labs';
import type { ChapterContent, Diagram, Practice } from './types';

const xuCourse: Course = {
  ...xuIndex,
  labs,
  bookAssets,
  loadChapter: chapterLoader(
    import.meta.glob<ChapterContent['lessons']>('./chapters/*/lessons.ts', { import: 'default' }),
    import.meta.glob<Diagram[]>('./chapters/*/diagrams.ts', { import: 'default' }),
    import.meta.glob<Practice>('./chapters/*/practice.ts', { import: 'default' }),
  ),
};

export default xuCourse;
