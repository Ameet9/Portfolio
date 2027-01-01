import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Credit, Crumbs, ProgressBar } from '../../components/book/bits';
import { button, card, link, muted, primaryButton } from '../../components/book/ui';
import { summarise, useBookProgress, useProgressStore } from '../../hooks/useBookProgress';
import { useCourse } from '../../hooks/useCourse';

export default function BookHome() {
  const current = useCourse();
  const { allLessons, chapters, course, findLesson } = current;
  const { resetProgress } = useProgressStore();
  const progress = useBookProgress();
  const { completed, total, percent, completedChapters, weak } = summarise(progress, current);
  const done = new Set(progress.completed);
  const last = findLesson(progress.last?.key);
  const nextOpen = allLessons.find((l) => !done.has(l.key));
  // Go back to the last lesson, or on to the next open one if that is finished.
  const target = last && !done.has(last.key) ? last : (nextOpen ?? allLessons[0]);
  const started = !!last || completed > 0;
  const bookmarks = progress.bookmarks.flatMap((key) => findLesson(key) ?? []);
  const quizzes = chapters.filter((c) => progress.quizzes[c.id]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const stats: [string, string][] = [
    ['Chapters', `${completedChapters} of ${chapters.length} done`],
    ['Lessons', `${total} in total`],
    ['Completed', String(completed)],
    ['Pending', String(total - completed)],
  ];

  return (
    <div className="space-y-10">
      <header className="space-y-3">
        <Crumbs items={[['System Design', '/system-design'], [course.title]]} />
        <h1 className="text-3xl font-bold">{course.title}</h1>
        <p className={`${muted} max-w-3xl`}>
          Every chapter of the book as short lessons, with redrawn diagrams you can click through,
          Hinglish explanations, quizzes and interview questions.
        </p>
        <Credit />
      </header>

      <section aria-label="Your progress" className={`${card} p-5 space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className={`text-sm ${muted}`}>
              {!started ? 'Start with' : nextOpen ? 'Continue with' : 'All done. Read again'}
            </p>
            <p className="text-lg font-semibold">{target.title}</p>
            <p className={`text-sm ${muted}`}>{target.chapter.title}</p>
          </div>
          <Link to={target.path} state={{ resume: true }} className={primaryButton}>
            {started ? 'Continue learning' : 'Start learning'}
          </Link>
        </div>
        <div>
          <p className="flex justify-between text-sm mb-1.5">
            <span>Overall progress</span>
            <strong>{percent}%</strong>
          </p>
          <ProgressBar value={percent} label="Overall progress" />
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className={`text-sm ${muted}`}>{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav aria-label="Course tools" className="flex flex-wrap gap-2">
        <Link to={`${course.basePath}/revision`} className={button}>
          Revision and flashcards
        </Link>
        <Link to={`${course.basePath}/coverage`} className={button}>
          Book page index
        </Link>
      </nav>

      {(weak.length > 0 || bookmarks.length > 0 || quizzes.length > 0) && (
        <div className="grid gap-6 md:grid-cols-3">
          {weak.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-2">Weak topics</h2>
              <ul className="space-y-1.5 text-sm">
                {weak.slice(0, 6).map(({ lesson, correct, total: all }) => (
                  <li key={lesson.key}>
                    <Link to={lesson.path} className={link}>
                      {lesson.title}
                    </Link>{' '}
                    <span className={muted}>
                      {correct}/{all} correct
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {bookmarks.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-2">Bookmarks</h2>
              <ul className="space-y-1.5 text-sm">
                {bookmarks.map((lesson) => (
                  <li key={lesson.key}>
                    <Link to={lesson.path} className={link}>
                      {lesson.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {quizzes.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-2">Quiz scores</h2>
              <ul className="space-y-1.5 text-sm">
                {quizzes.map((c) => {
                  const quiz = progress.quizzes[c.id];
                  return (
                    <li key={c.id}>
                      <Link to={`${course.basePath}/${c.id}#quiz`} className={link}>
                        {c.title}
                      </Link>{' '}
                      <span className={muted}>
                        last {quiz.correct}/{quiz.total}, best {quiz.best}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      <section>
        <h2 className="text-xl font-bold mb-4">Chapters</h2>
        <ol className="grid gap-4 md:grid-cols-2">
          {chapters.map((chapter) => {
            const read = chapter.lessons.filter((l) => done.has(`${chapter.id}/${l.id}`)).length;
            const all = chapter.lessons.length;
            return (
              <li key={chapter.id}>
                <Link
                  to={`${course.basePath}/${chapter.id}`}
                  className={`${card} h-full p-5 flex flex-col gap-2 hover:border-blue-500 dark:hover:border-blue-500`}
                >
                  <span className="font-semibold">
                    {chapter.number > 0 && `${chapter.number}. `}
                    {chapter.title}
                  </span>
                  <span className={`text-sm ${muted} flex-1`}>{chapter.summary}</span>
                  <span className="flex items-center gap-3 text-xs mt-1">
                    <span className="flex-1">
                      <ProgressBar
                        value={Math.round((read / all) * 100)}
                        label={`Progress in ${chapter.title}`}
                      />
                    </span>
                    <span className={muted}>
                      {read} of {all} {all === 1 ? 'lesson' : 'lessons'}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {started && (
        <p className={`text-sm ${muted}`}>
          Progress is saved in this browser only.{' '}
          <button
            type="button"
            className={`${link} cursor-pointer`}
            onClick={() => {
              if (window.confirm('Delete your progress, bookmarks and quiz scores?'))
                resetProgress();
            }}
          >
            Reset progress
          </button>
        </p>
      )}
    </div>
  );
}
