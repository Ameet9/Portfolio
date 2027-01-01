import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Credit, Crumbs } from '../../components/book/bits';
import { card, link, muted } from '../../components/book/ui';
import { assetLabel } from '../../data/book/assetKinds';
import { useCourse } from '../../hooks/useCourse';

export default function BookCoverage() {
  const { allLessons, bookAssets, course } = useCourse();
  const pages = Array.from({ length: course.pdfPages }, (_, i) => {
    const page = i + 1;
    return {
      page,
      lessons: allLessons.filter((l) => l.pages[0] <= page && page <= l.pages[1]),
      assets: bookAssets.filter((a) => a.page === page),
    };
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Crumbs
          items={[
            ['System Design', '/system-design'],
            ['Course', course.basePath],
            ['Book page index'],
          ]}
        />
        <h1 className="text-3xl font-bold">Book page index</h1>
        <p className={`${muted} max-w-3xl`}>
          Which lesson covers each of the {course.pdfPages} PDF pages, and which figures, tables and
          code samples on it are redrawn or rewritten there.
        </p>
      </header>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-gray-200 dark:border-gray-800">
              <th scope="col" className="px-4 py-2">
                PDF page
              </th>
              <th scope="col" className="px-4 py-2">
                Lesson
              </th>
              <th scope="col" className="px-4 py-2">
                Figures, tables and code
              </th>
            </tr>
          </thead>
          <tbody>
            {pages.map(({ page, lessons, assets }) => (
              <tr
                key={page}
                className="border-b last:border-0 border-gray-100 dark:border-gray-800/70 align-top"
              >
                <td className="px-4 py-1.5 tabular-nums">{page}</td>
                <td className="px-4 py-1.5">
                  {lessons.map((l) => (
                    <Link key={l.key} to={l.path} className={`${link} block`}>
                      {l.title}
                    </Link>
                  ))}
                </td>
                <td className="px-4 py-1.5">{assets.map((a) => assetLabel(a.id)).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Credit />
    </div>
  );
}
