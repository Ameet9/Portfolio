import { createContext, useContext } from 'react';
import type { Course } from '../data/book/define';

export const CourseContext = createContext<Course | null>(null);

/** The book that the current page belongs to. */
export function useCourse(): Course {
  const course = useContext(CourseContext);
  if (!course) throw new Error('useCourse needs a CourseContext provider');
  return course;
}
