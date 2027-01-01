import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DiagramView from '../../components/book/DiagramView';
import Flashcards from '../../components/book/Flashcards';
import Inline from '../../components/book/Inline';
import { Credit, Crumbs, InterviewList, Message } from '../../components/book/bits';
import { button, card, input, link, muted } from '../../components/book/ui';
import { Choice } from '../../components/book/widgets/controls';
import type { Diagram, InterviewLevel } from '../../data/book/types';
import { useChapters } from '../../hooks/useBookContent';
import { useCourse } from '../../hooks/useCourse';
import { QuickPoints } from './ChapterPractice';

const tabs = [
  ['notes', 'Quick notes'],
  ['definitions', 'Definitions'],
  ['cards', 'Flashcards'],
  ['diagrams', 'Diagrams'],
  ['questions', 'Interview questions'],
] as const;

type Tab = (typeof tabs)[number][0];

const levels: ['all' | InterviewLevel, string][] = [
  ['all', 'All levels'],
  ['basic', 'Basic'],
  ['intermediate', 'Intermediate'],
  ['advanced', 'Advanced'],
  ['scenario', 'Scenario'],
  ['practical', 'Practical'],
];

export default function BookRevision() {
  const { chapters, course } = useCourse();
  const [tab, setTab] = useState<Tab>('notes');
  const [chapterId, setChapterId] = useState('all');
  const [level, setLevel] = useState<'all' | InterviewLevel>('all');
  const [search, setSearch] = useState('');
  const loaded = useChapters(chapters.map((c) => c.id).join(','));

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const shown = chapters.filter((c) => chapterId === 'all' || c.id === chapterId);
  const term = search.trim().toLowerCase();
  const matches = (...texts: string[]) => texts.some((t) => t.toLowerCase().includes(term));

  const sections =
    loaded.status !== 'ready'
      ? []
      : shown.flatMap((chapter) => {
          const { practice, diagrams, lessons } = loaded.data[chapter.id];
          let body = null;
          if (tab === 'notes') {
            const items = practice.revision.filter((r) => matches(r));
            if (items.length) body = <QuickPoints items={items} />;
          } else if (tab === 'definitions') {
            const items = practice.flashcards.filter((f) => matches(...f));
            if (items.length)
              body = (
                <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
                  {items.map(([name, meaning]) => (
                    <div key={name}>
                      <dt className="font-semibold">
                        <Inline text={name} />
                      </dt>
                      <dd className="text-sm">
                        <Inline text={meaning} />
                      </dd>
                    </div>
                  ))}
                </dl>
              );
          } else if (tab === 'diagrams') {
            const items = diagrams.filter((d) => matches(d.title));
            if (items.length)
              body = (
                <div className="space-y-2">
                  {items.map((d) => (
                    <LazyDiagram key={d.id} diagram={d} />
                  ))}
                </div>
              );
          } else if (tab === 'questions') {
            const items = Object.values(lessons)
              .flatMap((l) => l.interview)
              .filter(([l, q, a]) => (level === 'all' || l === level) && matches(q, a));
            if (items.length) body = <InterviewList items={items} />;
          }
          return body ? [{ chapter, body }] : [];
        });

  const flashcards =
    loaded.status === 'ready' && tab === 'cards'
      ? shown.flatMap((c) => loaded.data[c.id].practice.flashcards.filter((f) => matches(...f)))
      : [];

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Crumbs
          items={[['System Design', '/system-design'], ['Course', course.basePath], ['Revision']]}
        />
        <h1 className="text-3xl font-bold">Revision</h1>
        <p className={muted}>Notes, definitions, diagrams and questions from every chapter.</p>
      </header>

      <div className="space-y-4">
        <Choice label="Section" options={tabs} value={tab} onChange={setTab} />
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Chapter"
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
            className={`${input} max-w-full`}
          >
            <option value="all">All chapters</option>
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          {tab === 'questions' && (
            <select
              aria-label="Level"
              value={level}
              onChange={(e) => setLevel(e.target.value as typeof level)}
              className={input}
            >
              {levels.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <input
            type="search"
            aria-label="Search revision"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={input}
          />
        </div>
      </div>

      {loaded.status === 'loading' && <p className={muted}>Loading revision…</p>}
      {loaded.status === 'error' && (
        <Message title="Revision did not load">
          <button type="button" className={button} onClick={loaded.retry}>
            Try again
          </button>
        </Message>
      )}
      {flashcards.length > 0 && (
        <div className="max-w-xl">
          <Flashcards key={`${chapterId} ${term}`} cards={flashcards} />
        </div>
      )}
      {sections.map(({ chapter, body }) => (
        <section key={chapter.id}>
          <h2 className="text-xl font-bold mb-3">
            <Link to={`${course.basePath}/${chapter.id}`} className="hover:underline">
              {chapter.title}
            </Link>
          </h2>
          {body}
        </section>
      ))}
      {loaded.status === 'ready' && !sections.length && !flashcards.length && (
        <p>
          Nothing matches.{' '}
          <button
            type="button"
            className={`${link} cursor-pointer`}
            onClick={() => {
              setSearch('');
              setLevel('all');
              setChapterId('all');
            }}
          >
            Clear the filters
          </button>
        </p>
      )}
      <Credit />
    </div>
  );
}

/** Draws the diagram only after it is opened, because there are hundreds. */
function LazyDiagram({ diagram }: { diagram: Diagram }) {
  const [open, setOpen] = useState(false);
  return (
    <details className={card} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="px-4 py-3 cursor-pointer text-sm font-medium">{diagram.title}</summary>
      {open && (
        <div className="px-4 pb-4">
          <DiagramView diagram={diagram} />
        </div>
      )}
    </details>
  );
}
