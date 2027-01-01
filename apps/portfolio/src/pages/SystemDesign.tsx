import { Link } from 'react-router-dom';
import { caseStudies, interviewTopics, patternStyles } from '../data/caseStudies';
import { sourceUrl } from '../lib/site';
import { course as xuCourse } from '../data/book/course';
import { course as ddiaCourse } from '../data/ddia/course';

const courseLinks = [
  [xuCourse.basePath, 'Open the book course'],
  [ddiaCourse.basePath, 'Open the data-intensive course'],
];

export default function SystemDesign() {
  return (
    <div className="space-y-16">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-2">System Design</h1>
          <p className="text-gray-600 dark:text-gray-400 max-w-3xl">
            {caseStudies.length} hands-on system design builds — each demonstrates a core architectural pattern
            with working code, not just diagrams. Follow the link on a case study for its source, or drill the
            interview questions below.
          </p>
        </div>
        <div className="shrink-0 flex flex-wrap sm:flex-col gap-2">
          {courseLinks.map(([path, label]) => (
            <Link
              key={path}
              to={path}
              className="px-4 py-2 rounded-lg text-sm font-medium text-center bg-blue-600 text-white hover:bg-blue-700"
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {/* Case Studies */}
      <section className="space-y-6">
        <h2 className="text-xl font-bold">Case Studies</h2>
        <div className="space-y-6">
          {caseStudies.map((cs) => (
            <article
              key={cs.id}
              className="rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden"
            >
              {/* Header bar */}
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 bg-gray-50 dark:bg-gray-800/50">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${patternStyles[cs.pattern] ?? 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}>
                      {cs.pattern}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">{cs.date}</span>
                  </div>
                  <h3 className="text-lg font-semibold">{cs.title}</h3>
                </div>
                <a
                  href={sourceUrl(cs.path)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View code: ${cs.title}`}
                  className="shrink-0 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View code →
                </a>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4">
                {/* Problem */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">The Problem</div>
                  <p className="text-gray-700 dark:text-gray-300 italic">"{cs.problem}"</p>
                </div>

                {/* Architecture */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">Architecture</div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 font-mono bg-gray-50 dark:bg-gray-800 rounded p-3 leading-relaxed">
                    {cs.architecture}
                  </p>
                </div>

                {/* Key insight */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">Key Insight</div>
                  <p className="text-sm text-gray-700 dark:text-gray-300">{cs.keyInsight}</p>
                </div>

                {/* Concepts + Stack */}
                <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex flex-wrap gap-1.5">
                    {cs.concepts.map((c) => (
                      <span key={c} className="px-2 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                        {c}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:ml-auto">
                    {cs.stack.map((t) => (
                      <span key={t} className="px-2 py-0.5 text-xs rounded border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Interview Questions by Topic */}
      <section className="space-y-6">
        <h2 className="text-xl font-bold">Interview Questions by Pattern</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {interviewTopics.map((topic) => (
            <div
              key={topic.title}
              className="p-5 rounded-xl border border-gray-200 dark:border-gray-800"
            >
              <h3 className="font-semibold mb-3">{topic.title}</h3>
              <ul className="space-y-2">
                {topic.questions.map((q) => (
                  <li key={q} className="flex gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <span className="text-gray-300 dark:text-gray-400 shrink-0 mt-0.5">→</span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Full answers are on the{' '}
          <Link to="/interview" className="underline hover:text-gray-900 dark:hover:text-white">
            Interview Prep page
          </Link>
        </p>
      </section>

    </div>
  );
}
