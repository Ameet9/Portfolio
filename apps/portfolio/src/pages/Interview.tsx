import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AnswerText from '../components/AnswerText';
import FilterBar from '../components/FilterBar';
import InlineText from '../components/InlineText';
import { qas, type QA, type QACategory } from '../data/interviewQuestions';
import { useQueryParam } from '../hooks/useQueryParam';
import { matchesQuery } from '../lib/search';

const categoryStyles: Record<QACategory, string> = {
  'JavaScript':    'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  'Python':        'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  'System Design': 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  'React & Angular': 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  'Vue':           'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  'DSA':           'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
};

const PAGE_SIZE = 30;
const categories = Object.keys(categoryStyles) as QACategory[];

function QACard({ qa }: { qa: QA }) {
  const [open, setOpen] = useState(false);
  const answerId = `answer-${qa.id}`;

  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={answerId}
        className="w-full flex items-start justify-between gap-4 p-5 text-left hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
      >
        <span className="flex-1 min-w-0">
          <span className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${categoryStyles[qa.category]}`}>{qa.category}</span>
            {qa.tags.slice(0, 3).map((t) => (
              <span key={t} className="px-1.5 py-0.5 rounded text-xs bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">{t}</span>
            ))}
          </span>
          <span className="block font-medium text-gray-900 dark:text-white leading-snug"><InlineText text={qa.question} /></span>
        </span>
        <span className="text-gray-500 dark:text-gray-400 mt-0.5 text-lg select-none" aria-hidden="true">{open ? '−' : '+'}</span>
      </button>

      <div id={answerId} hidden={!open} className="px-5 pb-5 pt-4 border-t border-gray-100 dark:border-gray-800">
        {open && <AnswerText text={qa.answer} />}
      </div>
    </div>
  );
}

export default function Interview() {
  const [search, setSearch] = useQueryParam('q');
  const [categoryParam, setCategory] = useQueryParam('category');
  const active = categories.find((c) => c === categoryParam) ?? 'All';
  const [shown, setShown] = useState(PAGE_SIZE);

  const query = useDeferredValue(search);
  const matching = useMemo(() => qas.filter((q) => matchesQuery(query, [q.question, q.answer, ...q.tags])), [query]);
  const filtered = active === 'All' ? matching : matching.filter((q) => q.category === active);
  const options = [
    { value: 'All' as const, count: matching.length },
    ...categories.map((value) => ({ value, count: matching.filter((q) => q.category === value).length })),
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-2">Interview Preparation</h1>
        <p className="text-gray-600 dark:text-gray-400">
          {qas.length} senior-level questions and answers covering language mechanics, system design patterns,
          frontend architecture, and data structures.
        </p>
      </div>

      <FilterBar
        label="Search questions and answers"
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setShown(PAGE_SIZE);
        }}
        options={options}
        active={active}
        onSelect={(value) => {
          setCategory(value === 'All' ? '' : value);
          setShown(PAGE_SIZE);
        }}
      />

      <p className="text-sm text-gray-600 dark:text-gray-400" role="status">
        {filtered.length === 0
          ? 'No questions match. Try a different word or category.'
          : `Showing ${Math.min(shown, filtered.length)} of ${filtered.length}`}
      </p>

      <div className="space-y-3">
        {filtered.slice(0, shown).map((qa) => (
          <QACard key={qa.id} qa={qa} />
        ))}
      </div>

      {filtered.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE_SIZE)}
          className="px-5 py-2.5 border border-gray-300 dark:border-gray-700 font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          Show more ({filtered.length - shown} left)
        </button>
      )}

      <div className="text-sm text-gray-500 dark:text-gray-400 pt-4 border-t border-gray-100 dark:border-gray-800">
        Source notes: <Link to="/learning" className="underline hover:text-gray-900 dark:hover:text-white">Engineering Notebook</Link>
      </div>
    </div>
  );
}
