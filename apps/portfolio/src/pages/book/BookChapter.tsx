import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Flashcards from '../../components/book/Flashcards';
import Quiz from '../../components/book/Quiz';
import {
  BackToCourse,
  Credit,
  Crumbs,
  Message,
  ProgressBar,
  SourceTag,
} from '../../components/book/bits';
import { button, card, muted } from '../../components/book/ui';
import { lessonKey } from '../../data/book/define';
import { useBookProgress } from '../../hooks/useBookProgress';
import { useChapters } from '../../hooks/useBookContent';
import { useCourse } from '../../hooks/useCourse';
import { Assignments, QuickPoints, References } from './ChapterPractice';

const heading = 'text-xl font-bold mb-4 scroll-mt-24';

export default function BookChapter() {
  const { chapters, course, findChapter } = useCourse();
  const { chapterId } = useParams();
  const { hash } = useLocation();
  const chapter = findChapter(chapterId);
  const progress = useBookProgress();
  const loaded = useChapters(chapter?.id ?? chapters[0].id);
  const ready = loaded.status === 'ready';

  useEffect(() => {
    const target = ready && hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else if (!hash) window.scrollTo(0, 0);
  }, [chapterId, hash, ready]);

  if (!chapter)
    return (
      <Message title="Chapter not found">
        <BackToCourse />
      </Message>
    );

  const done = new Set(progress.completed);
  const read = chapter.lessons.filter((l) => done.has(lessonKey(chapter.id, l.id))).length;
  const percent = Math.round((read / chapter.lessons.length) * 100);
  const score = progress.quizzes[chapter.id];
  const index = chapters.indexOf(chapter);
  const previous = chapters[index - 1];
  const next = chapters[index + 1];
  const practice = ready ? loaded.data[chapter.id].practice : null;

  return (
    <div className="space-y-12">
      <header className="space-y-3">
        <Crumbs
          items={[
            ['System Design', '/system-design'],
            ['Course', course.basePath],
            [chapter.title],
          ]}
        />
        <h1 className="text-3xl font-bold">
          {chapter.number > 0 && `${chapter.number}. `}
          {chapter.title}
        </h1>
        <p className={`${muted} max-w-3xl`}>{chapter.summary}</p>
        <div className="max-w-md">
          <p className={`text-sm mb-1.5 ${muted}`}>
            {read} of {chapter.lessons.length} lessons completed
          </p>
          <ProgressBar value={percent} label="Chapter progress" />
        </div>
      </header>

      <section>
        <h2 className={heading}>Lessons</h2>
        <ol className={`${card} divide-y divide-gray-200 dark:divide-gray-800 overflow-hidden`}>
          {chapter.lessons.map((lesson, i) => {
            const key = lessonKey(chapter.id, lesson.id);
            return (
              <li key={key}>
                <Link
                  to={`${course.basePath}/${key}`}
                  className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50"
                >
                  <span className={`w-5 text-sm ${muted}`}>{i + 1}</span>
                  <span className="flex-1 font-medium">{lesson.title}</span>
                  {done.has(key) && (
                    <span className="text-sm text-emerald-700 dark:text-emerald-400">Done</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {loaded.status === 'loading' && <p className={muted}>Loading practice…</p>}
      {loaded.status === 'error' && (
        <Message title="The practice section did not load">
          <button type="button" className={button} onClick={loaded.retry}>
            Try again
          </button>
        </Message>
      )}
      {practice && (
        <>
          <section>
            <h2 id="revision" className={heading}>
              Quick revision
            </h2>
            <QuickPoints items={practice.revision} />
          </section>
          <section>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <h2 id="quiz" className="text-xl font-bold scroll-mt-24">
                Quiz
              </h2>
              <SourceTag from="course" />
              {score && (
                <span className={`text-sm ${muted}`}>
                  Last score {score.correct} of {score.total}, best {score.best}
                </span>
              )}
            </div>
            <div className="max-w-3xl">
              <Quiz key={chapter.id} chapterId={chapter.id} questions={practice.quiz} />
            </div>
          </section>
          <section>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <h2 className="text-xl font-bold">Flashcards</h2>
              <SourceTag from="course" />
            </div>
            <div className="max-w-xl">
              <Flashcards key={chapter.id} cards={practice.flashcards} />
            </div>
          </section>
          <section>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <h2 className="text-xl font-bold">Assignments</h2>
              <SourceTag from="course" />
            </div>
            <Assignments items={practice.assignments} />
          </section>
          {practice.references.length > 0 && (
            <section>
              <h2 className={heading}>Sources and further reading</h2>
              <References items={practice.references} />
            </section>
          )}
        </>
      )}

      <nav aria-label="Chapters" className="flex flex-wrap justify-between gap-3">
        {previous ? (
          <Link to={`${course.basePath}/${previous.id}`} className={button}>
            ← {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to={`${course.basePath}/${next.id}`} className={button}>
            {next.title} →
          </Link>
        )}
      </nav>
      <Credit />
    </div>
  );
}
