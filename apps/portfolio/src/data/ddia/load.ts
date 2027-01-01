import { chapterLoader, type Course } from '../book/define';
import { bookAssets } from './assets';
import { ddiaIndex } from './course';
import { labs } from './labs';
import type { ChapterContent, Diagram, Practice } from '../book/types';

const ddiaCourse: Course = {
  ...ddiaIndex,
  labs,
  bookAssets,
  loadChapter: chapterLoader(
    import.meta.glob<ChapterContent['lessons']>('./chapters/*/lessons.ts', { import: 'default' }),
    import.meta.glob<Diagram[]>('./chapters/*/diagrams.ts', { import: 'default' }),
    import.meta.glob<Practice>('./chapters/*/practice.ts', { import: 'default' }),
  ),
};

export default ddiaCourse;
