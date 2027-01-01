import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Blocks, { headingId } from '../../components/book/Blocks';
import CodeLabView from '../../components/book/CodeLabView';
import Inline from '../../components/book/Inline';
import {
  BackToCourse,
  Credit,
  Crumbs,
  InterviewList,
  Message,
  SourceTag,
} from '../../components/book/bits';
import { button, card, muted, primaryButton } from '../../components/book/ui';
import type { LessonRef } from '../../data/book/define';
import type { Block, ChapterContent, LessonContent } from '../../data/book/types';
import { useBookProgress, useProgressStore } from '../../hooks/useBookProgress';
import { useChapters } from '../../hooks/useBookContent';
import { useCourse } from '../../hooks/useCourse';

export default function BookLesson() {
  const { chapters, course, findLesson } = useCourse();
  const { chapterId, lessonId } = useParams();
  const lesson = findLesson(`${chapterId}/${lessonId}`);
  const loaded = useChapters(lesson?.chapter.id ?? chapters[0].id);

  if (!lesson)
    return (
      <Message title="Lesson not found">
        <BackToCourse />
      </Message>
    );

  return (
    <div className="space-y-6">
      <Crumbs
        items={[
          ['System Design', '/system-design'],
          ['Course', course.basePath],
          [lesson.chapter.title, `${course.basePath}/${lesson.chapter.id}`],
          [lesson.title],
        ]}
      />
      {loaded.status === 'loading' && <p className={muted}>Loading lesson…</p>}
      {loaded.status === 'error' && (
        <Message title="The lesson did not load">
          <button type="button" className={button} onClick={loaded.retry}>
            Try again
          </button>
        </Message>
      )}
      {loaded.status === 'ready' && (
        <Lesson key={lesson.key} lesson={lesson} content={loaded.data[lesson.chapter.id]} />
      )}
    </div>
  );
}

/** Restores or resets the scroll position, saves it, and draws the bar at the top. */
function ReadingProgress({ lessonKey }: { lessonKey: string }) {
  const { state, hash } = useLocation();
  const { last } = useBookProgress();
  const { savePosition } = useProgressStore();
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const anchor = hash && document.getElementById(hash.slice(1));
    if (anchor) anchor.scrollIntoView();
    else window.scrollTo(0, state?.resume && last?.key === lessonKey ? last.scroll : 0);

    let timer: number | undefined;
    const onScroll = () => {
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setPercent(height > 0 ? Math.min(100, (window.scrollY / height) * 100) : 100);
      clearTimeout(timer);
      timer = window.setTimeout(() => savePosition(lessonKey, window.scrollY), 400);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
    // Runs once per lesson: the parent gives each lesson its own key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed top-0 inset-x-0 h-1 z-50" aria-hidden="true">
      <div className="h-full bg-blue-600" style={{ width: `${percent}%` }} />
    </div>
  );
}

function Section({
  id,
  title,
  from,
  children,
}: {
  id: string;
  title: string;
  from: 'book' | 'course';
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h2 id={id} className="text-xl font-bold scroll-mt-24">
          {title}
        </h2>
        <SourceTag from={from} />
      </div>
      {children}
    </section>
  );
}

const useRows = [
  ['why', 'Why use it'],
  ['where', 'Where it is used'],
  ['when', 'When to use it'],
  ['avoid', 'When not to use it'],
] as const;

const useLists = [
  ['pros', 'Advantages'],
  ['cons', 'Disadvantages'],
  ['mistakes', 'Common mistakes'],
] as const;

const exampleRows = [
  ['beginner', 'Beginner'],
  ['realWorld', 'Real world'],
  ['industry', 'Industry'],
  ['situation', 'Situation'],
] as const;

function Lesson({ lesson, content }: { lesson: LessonRef; content: ChapterContent }) {
  const { allLessons, course, labs } = useCourse();
  const { toggleBookmark, toggleCompleted } = useProgressStore();
  const progress = useBookProgress();
  const body: LessonContent = content.lessons[lesson.id];
  const lab = labs[lesson.key];
  const done = progress.completed.includes(lesson.key);
  const saved = progress.bookmarks.includes(lesson.key);
  const index = allLessons.indexOf(lesson);
  const previous = allLessons[index - 1];
  const next = allLessons[index + 1];
  const [first, last] = lesson.pages;

  const headings = body.concept.flatMap((b: Block) =>
    typeof b === 'object' && 'h' in b ? [b.h] : [],
  );
  const toc: [id: string, label: string, nested?: boolean][] = [
    ['key', 'Important concepts'],
    ['concept', 'Concept and diagrams'],
    ...headings.map((h): [string, string, boolean] => [headingId(h), h, true]),
    ['easy', 'Easy explanation'],
    ['hinglish', 'Hinglish explanation'],
    ['examples', 'Examples'],
    ['use', 'Why, where and when'],
    ...(lab ? [['lab', 'Try the code'] as [string, string]] : []),
    ['interview', 'Interview questions'],
  ];

  const contents = (
    <ul className="space-y-1.5 text-sm">
      {toc.map(([id, label, nested]) => (
        <li key={id} className={nested ? 'pl-4' : ''}>
          <a href={`#${id}`} className={`${muted} hover:underline`}>
            {label}
          </a>
        </li>
      ))}
    </ul>
  );

  const chapterNav = (
    <ol className="space-y-0.5 text-sm">
      {lesson.chapter.lessons.map((l) => {
        const key = `${lesson.chapter.id}/${l.id}`;
        const current = l.id === lesson.id;
        return (
          <li key={l.id}>
            <Link
              to={`${course.basePath}/${key}`}
              aria-current={current ? 'page' : undefined}
              className={`flex gap-2 px-3 py-1.5 rounded-lg ${
                current
                  ? 'bg-blue-50 dark:bg-blue-950 font-medium'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <span className="flex-1">{l.title}</span>
              {progress.completed.includes(key) && (
                <span className="text-emerald-700 dark:text-emerald-400">
                  <span aria-hidden="true">✓</span>
                  <span className="sr-only">Done</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );

  const actions = (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        aria-pressed={done}
        className={done ? button : primaryButton}
        onClick={() => toggleCompleted(lesson.key)}
      >
        {done ? '✓ Completed' : 'Mark as complete'}
      </button>
      <button
        type="button"
        aria-pressed={saved}
        className={button}
        onClick={() => toggleBookmark(lesson.key)}
      >
        {saved ? '★ Bookmarked' : '☆ Bookmark'}
      </button>
    </div>
  );

  return (
    <>
      <ReadingProgress lessonKey={lesson.key} />
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_13rem] gap-10">
        <nav aria-label="Lessons in this chapter" className="hidden lg:block">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto">{chapterNav}</div>
        </nav>

        <article className="space-y-12 min-w-0">
          <header className="space-y-4">
            <h1 className="text-3xl font-bold">{lesson.title}</h1>
            <p className={`text-sm ${muted}`}>
              Lesson {lesson.chapter.lessons.findIndex((l) => l.id === lesson.id) + 1} of{' '}
              {lesson.chapter.lessons.length} · Book PDF{' '}
              {first === last ? `page ${first}` : `pages ${first} to ${last}`}
            </p>
            {actions}
            <details className={`${card} p-4 lg:hidden`}>
              <summary className="cursor-pointer font-medium">Lessons in this chapter</summary>
              <div className="mt-3">{chapterNav}</div>
            </details>
            <details className={`${card} p-4 xl:hidden`}>
              <summary className="cursor-pointer font-medium">On this page</summary>
              <div className="mt-3">{contents}</div>
            </details>
          </header>

          <section aria-labelledby="key" className={`${card} p-5 bg-gray-50 dark:bg-gray-800/50`}>
            <h2 id="key" className="font-semibold mb-2 scroll-mt-24">
              Important concepts
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-sm">
              {body.key.map((point) => (
                <li key={point}>
                  <Inline text={point} />
                </li>
              ))}
            </ul>
          </section>

          <Section id="concept" title="Concept and diagrams" from="book">
            <Blocks blocks={body.concept} diagrams={content.diagrams} />
          </Section>

          <Section id="easy" title="Easy explanation" from="course">
            <p className="leading-relaxed">
              <Inline text={body.easy} />
            </p>
          </Section>

          <Section id="hinglish" title="Hinglish explanation" from="course">
            <p className="leading-relaxed" lang="hi-Latn">
              <Inline text={body.hinglish} />
            </p>
          </Section>

          <Section id="examples" title="Examples" from="course">
            <dl className="grid gap-4 sm:grid-cols-2">
              {exampleRows.map(([id, label]) => (
                <div key={id} className={`${card} p-4`}>
                  <dt className="font-semibold text-sm mb-1">{label}</dt>
                  <dd className="text-sm leading-relaxed">
                    <Inline text={body.examples[id]} />
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="use" title="Why, where and when" from="course">
            <dl className="space-y-3">
              {useRows.map(([id, label]) => (
                <div key={id} className="sm:grid sm:grid-cols-[10rem_1fr] gap-4">
                  <dt className="font-semibold">{label}</dt>
                  <dd>
                    <Inline text={body.use[id]} />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-4 mt-6 sm:grid-cols-3">
              {useLists.map(([id, label]) => (
                <div key={id}>
                  <h3 className="font-semibold mb-2">{label}</h3>
                  <ul className="list-disc pl-5 space-y-1 text-sm">
                    {body.use[id].map((item) => (
                      <li key={item}>
                        <Inline text={item} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          {lab && (
            <Section id="lab" title="Try the code" from="course">
              <CodeLabView lab={lab} />
            </Section>
          )}

          <Section id="interview" title="Interview questions" from="course">
            <InterviewList items={body.interview} />
          </Section>

          <footer className="space-y-6 border-t border-gray-200 dark:border-gray-800 pt-6">
            {actions}
            <nav aria-label="Previous and next lesson" className="grid gap-3 sm:grid-cols-2">
              {previous ? (
                <Link to={previous.path} className={`${card} p-4 hover:border-blue-500`}>
                  <span className={`block text-sm ${muted}`}>Previous</span>
                  {previous.title}
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link to={next.path} className={`${card} p-4 hover:border-blue-500 sm:text-right`}>
                  <span className={`block text-sm ${muted}`}>
                    {next.chapter === lesson.chapter ? 'Next' : `Next: ${next.chapter.title}`}
                  </span>
                  {next.title}
                </Link>
              )}
            </nav>
            <Link to={`${course.basePath}/${lesson.chapter.id}#quiz`} className={button}>
              Take the chapter quiz
            </Link>
            <Credit />
          </footer>
        </article>

        <aside className="hidden xl:block">
          <nav
            aria-label="On this page"
            className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto"
          >
            <p className="font-semibold text-sm mb-2">On this page</p>
            {contents}
          </nav>
        </aside>
      </div>
    </>
  );
}
