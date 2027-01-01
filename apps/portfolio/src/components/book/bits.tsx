import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { InterviewLevel, LessonContent } from '../../data/book/types';
import { useCourse } from '../../hooks/useCourse';
import Inline from './Inline';
import { card, link, muted } from './ui';

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className="h-2.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden"
    >
      <div
        className="h-full rounded-full bg-blue-600 transition-[width]"
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

export function Crumbs({ items }: { items: [label: string, to?: string][] }) {
  return (
    <nav aria-label="Breadcrumb" className={`text-sm ${muted}`}>
      <ol className="flex flex-wrap gap-x-2">
        {items.map(([label, to], i) => (
          <li key={label} className="flex gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {to ? (
              <Link to={to} className="hover:underline">
                {label}
              </Link>
            ) : (
              <span aria-current="page">{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Credit() {
  const { course } = useCourse();
  return (
    <p className={`text-xs ${muted}`}>
      These are study notes in original wording, based on <cite>{course.book}</cite> by{' '}
      {course.author}. The diagrams are redrawn. Buy the book for the author’s full text.
    </p>
  );
}

/** Tells readers whether a section covers the book or was added for teaching. */
export function SourceTag({ from }: { from: 'book' | 'course' }) {
  return (
    <span
      className={`text-xs font-medium px-2 py-0.5 rounded whitespace-nowrap ${
        from === 'book'
          ? 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100'
          : 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100'
      }`}
    >
      {from === 'book' ? 'From the book' : 'Added by this course'}
    </span>
  );
}

const levels: Record<InterviewLevel, string> = {
  basic: 'Basic',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  scenario: 'Scenario',
  practical: 'Practical',
};

export function InterviewList({ items }: { items: LessonContent['interview'] }) {
  return (
    <div className="space-y-2">
      {items.map(([level, question, answer]) => (
        <details key={question} className={`${card} group`}>
          <summary className="px-4 py-3 cursor-pointer text-sm font-medium">
            <span className={`mr-2 text-xs ${muted}`}>{levels[level]}</span>
            <Inline text={question} />
          </summary>
          <p className="px-4 pb-4 text-sm leading-relaxed">
            <Inline text={answer} />
          </p>
        </details>
      ))}
    </div>
  );
}

export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={`${card} p-6 text-center space-y-3`}>
      <h1 className="text-xl font-bold">{title}</h1>
      {children}
    </div>
  );
}

export function BackToCourse() {
  const { course } = useCourse();
  return (
    <Link to={course.basePath} className={link}>
      Back to the course
    </Link>
  );
}
