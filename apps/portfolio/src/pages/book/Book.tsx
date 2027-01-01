import { Route, Routes } from 'react-router-dom';
import BookChapter from './BookChapter';
import BookCoverage from './BookCoverage';
import BookHome from './BookHome';
import BookLesson from './BookLesson';
import BookRevision from './BookRevision';

/** All pages under /system-design/book. */
export default function Book() {
  return (
    <Routes>
      <Route index element={<BookHome />} />
      <Route path="revision" element={<BookRevision />} />
      <Route path="coverage" element={<BookCoverage />} />
      <Route path=":chapterId" element={<BookChapter />} />
      <Route path=":chapterId/:lessonId" element={<BookLesson />} />
    </Routes>
  );
}
