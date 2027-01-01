import type { CodeLab, ChapterContent, ChapterMeta, Diagram, LessonMeta, Practice } from './types';
import type { BookAsset } from './assetKinds';

export interface CourseInfo {
  title: string;
  basePath: string;
  book: string;
  author: string;
  pdfPages: number;
  /** localStorage key for this course's progress. */
  storageKey: string;
}

export interface LessonRef extends LessonMeta {
  chapter: ChapterMeta;
  /** Progress key, unique within the course. */
  key: string;
  path: string;
}

export interface CourseIndex {
  course: CourseInfo;
  chapters: ChapterMeta[];
  allLessons: LessonRef[];
  findChapter: (id: string | undefined) => ChapterMeta | undefined;
  findLesson: (key: string | undefined) => LessonRef | undefined;
}

/** Everything the course pages need to show one book. */
export interface Course extends CourseIndex {
  labs: Record<string, CodeLab>;
  bookAssets: BookAsset[];
  loadChapter: (id: string) => Promise<ChapterContent>;
}

export const lessonKey = (chapterId: string, lessonId: string) => `${chapterId}/${lessonId}`;

export function defineCourse(course: CourseInfo, chapters: ChapterMeta[]): CourseIndex {
  const allLessons = chapters.flatMap((chapter) =>
    chapter.lessons.map((lesson) => {
      const key = lessonKey(chapter.id, lesson.id);
      return { ...lesson, chapter, key, path: `${course.basePath}/${key}` };
    }),
  );
  return {
    course,
    chapters,
    allLessons,
    findChapter: (id) => chapters.find((c) => c.id === id),
    findLesson: (key) => allLessons.find((l) => l.key === key),
  };
}

type Files<T> = Record<string, () => Promise<T>>;

/** Each chapter part is its own chunk, so a lesson only downloads its chapter. */
export function chapterLoader(
  lessons: Files<ChapterContent['lessons']>,
  diagrams: Files<Diagram[]>,
  practice: Files<Practice>,
): Course['loadChapter'] {
  const cache = new Map<string, Promise<ChapterContent>>();
  return (id) => {
    const cached = cache.get(id);
    if (cached) return cached;
    const path = `./chapters/${id}`;
    const promise = Promise.all([
      lessons[`${path}/lessons.ts`](),
      diagrams[`${path}/diagrams.ts`](),
      practice[`${path}/practice.ts`](),
    ]).then(([l, d, p]) => ({ lessons: l, diagrams: d, practice: p }));
    // Do not cache a failed download, so that "Try again" can work.
    promise.catch(() => cache.delete(id));
    cache.set(id, promise);
    return promise;
  };
}
