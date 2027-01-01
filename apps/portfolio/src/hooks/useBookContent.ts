import { useCallback, useEffect, useState } from 'react';
import type { ChapterContent } from '../data/book/types';
import { useCourse } from './useCourse';

export type Loaded<T> =
  { status: 'loading' } | { status: 'error'; retry: () => void } | { status: 'ready'; data: T };

/** Loads one or more chapters. `ids` is a comma-separated list, so it is stable between renders. */
export function useChapters(ids: string): Loaded<Record<string, ChapterContent>> {
  const { loadChapter } = useCourse();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    ids: string;
    data: Record<string, ChapterContent> | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const list = ids.split(',');
    Promise.all(list.map(loadChapter))
      .then((all) => Object.fromEntries(all.map((content, i) => [list[i], content])))
      .catch(() => null)
      .then((data) => {
        if (active) setResult({ ids, data });
      });
    return () => {
      active = false;
    };
  }, [ids, attempt, loadChapter]);

  const retry = useCallback(() => {
    setResult(null);
    setAttempt((n) => n + 1);
  }, []);

  if (result?.ids !== ids) return { status: 'loading' };
  if (!result.data) return { status: 'error', retry };
  return { status: 'ready', data: result.data };
}
