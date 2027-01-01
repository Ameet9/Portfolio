import { useSyncExternalStore } from 'react';
import type { CourseIndex } from '../data/book/define';
import { useCourse } from './useCourse';

export interface QuizResult {
  correct: number;
  total: number;
  best: number;
  attempts: number;
  /** Correct answers and questions per lesson id, from the latest attempt. */
  byLesson: Record<string, [correct: number, total: number]>;
}

export interface BookProgress {
  completed: string[];
  bookmarks: string[];
  quizzes: Record<string, QuizResult>;
  last: { key: string; scroll: number } | null;
}

const empty: BookProgress = { completed: [], bookmarks: [], quizzes: {}, last: null };

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Reads saved progress. Anything damaged falls back to an empty value. */
function parse(text: string): BookProgress {
  try {
    const data = JSON.parse(text) ?? {};
    const quizzes = Object.entries((data.quizzes ?? {}) as Record<string, QuizResult>).filter(
      ([, q]) => q && Number.isFinite(q.correct) && Number.isFinite(q.total) && q.byLesson,
    );
    return {
      completed: strings(data.completed),
      bookmarks: strings(data.bookmarks),
      quizzes: Object.fromEntries(quizzes),
      last:
        typeof data.last?.key === 'string'
          ? { key: data.last.key, scroll: Number(data.last.scroll) || 0 }
          : null,
    };
  } catch {
    return empty;
  }
}

const toggle = (list: string[], key: string) =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

/** Keeps the progress of one course in localStorage. */
function createStore(storageKey: string) {
  /** Returns null when nothing is stored or storage is blocked. */
  function read(): BookProgress | null {
    try {
      const text = localStorage.getItem(storageKey);
      return text === null ? null : parse(text);
    } catch {
      return null;
    }
  }

  let state = read() ?? empty;
  const listeners = new Set<() => void>();

  function update(change: (current: BookProgress) => Partial<BookProgress>) {
    // Start from storage, because another tab may have saved something since.
    const current = read() ?? state;
    state = { ...current, ...change(current) };
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Storage is full or blocked. Progress still works until the tab closes.
    }
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    // Keeps several open tabs in step.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      state = read() ?? empty;
      listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  }

  const toggleCompleted = (key: string) =>
    update((now) => ({ completed: toggle(now.completed, key) }));

  const toggleBookmark = (key: string) =>
    update((now) => ({ bookmarks: toggle(now.bookmarks, key) }));

  const savePosition = (key: string, scroll: number) =>
    update(() => ({ last: { key, scroll: Math.round(scroll) } }));

  function saveQuiz(chapterId: string, answers: { lesson: string; correct: boolean }[]) {
    const byLesson: QuizResult['byLesson'] = {};
    for (const { lesson, correct } of answers) {
      const [right, all] = byLesson[lesson] ?? [0, 0];
      byLesson[lesson] = [right + (correct ? 1 : 0), all + 1];
    }
    const correct = answers.filter((a) => a.correct).length;
    update(({ quizzes }) => ({
      quizzes: {
        ...quizzes,
        [chapterId]: {
          correct,
          total: answers.length,
          best: Math.max(quizzes[chapterId]?.best ?? 0, correct),
          attempts: (quizzes[chapterId]?.attempts ?? 0) + 1,
          byLesson,
        },
      },
    }));
  }

  const resetProgress = () => update(() => empty);

  return {
    subscribe,
    get: () => state,
    toggleCompleted,
    toggleBookmark,
    savePosition,
    saveQuiz,
    resetProgress,
  };
}

const stores = new Map<string, ReturnType<typeof createStore>>();

/** The actions that change progress in the current course. */
export function useProgressStore() {
  const { storageKey } = useCourse().course;
  let store = stores.get(storageKey);
  if (!store) stores.set(storageKey, (store = createStore(storageKey)));
  return store;
}

export function useBookProgress(): BookProgress {
  const store = useProgressStore();
  return useSyncExternalStore(store.subscribe, store.get, () => empty);
}

export function summarise(progress: BookProgress, { allLessons, chapters }: CourseIndex) {
  const done = new Set(progress.completed);
  const completed = allLessons.filter((l) => done.has(l.key)).length;
  const completedChapters = chapters.filter((c) =>
    c.lessons.every((l) => done.has(`${c.id}/${l.id}`)),
  ).length;
  const weak = allLessons
    .flatMap((lesson) => {
      const score = progress.quizzes[lesson.chapter.id]?.byLesson[lesson.id];
      return score && score[0] < score[1] ? [{ lesson, correct: score[0], total: score[1] }] : [];
    })
    .sort((a, b) => a.correct / a.total - b.correct / b.total);
  return {
    completed,
    total: allLessons.length,
    percent: Math.round((completed / allLessons.length) * 100),
    completedChapters,
    weak,
  };
}
