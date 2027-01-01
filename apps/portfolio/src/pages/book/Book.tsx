import { Route, Routes } from 'react-router-dom';
import type { Course } from '../../data/book/define';
import { CourseContext } from '../../hooks/useCourse';
import BookChapter from './BookChapter';
import BookCoverage from './BookCoverage';
import BookHome from './BookHome';
import BookLesson from './BookLesson';
import BookRevision from './BookRevision';

/** All pages of one book course. */
export default function Book({ course }: { course: Course }) {
  return (
    <CourseContext.Provider value={course}>
      <Routes>
        <Route index element={<BookHome />} />
        <Route path="revision" element={<BookRevision />} />
        <Route path="coverage" element={<BookCoverage />} />
        <Route path=":chapterId" element={<BookChapter />} />
        <Route path=":chapterId/:lessonId" element={<BookLesson />} />
      </Routes>
    </CourseContext.Provider>
  );
}
