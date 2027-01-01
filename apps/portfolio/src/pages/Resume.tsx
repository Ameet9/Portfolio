import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { profile } from '../data/profile';
import siteStats from '../data/siteStats.json';

const work = [
  {
    title: 'Crawl Finder',
    to: '/crawl',
    detail:
      'Website crawler with a live online demo: TypeScript, streaming results, SSRF protection, robots.txt support, and unit and integration tests.',
  },
  {
    title: `${siteStats.projects} hands-on projects`,
    to: '/projects',
    detail: 'Working implementations in system design, React, Vue, Angular, Python and algorithms, each with source code.',
  },
  {
    title: `${siteStats.caseStudies} system design case studies`,
    to: '/system-design',
    detail: 'Replication, queues, sagas, idempotency, consistent hashing, tracing and more, built and explained.',
  },
];

const linkStyle = 'underline underline-offset-2 hover:text-gray-900 dark:hover:text-white transition-colors';

export default function Resume() {
  const { name, title, location, email, github, linkedin, summary, skills, experience, education } = profile;

  return (
    <div className="space-y-10 max-w-4xl mx-auto">
      <header className="text-center space-y-3 pb-8 border-b border-gray-200 dark:border-gray-800">
        <h1 className="text-4xl font-bold">{name}</h1>
        <p className="text-xl text-gray-600 dark:text-gray-400">{title}</p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-gray-600 dark:text-gray-400">
          {location && <span>{location}</span>}
          {email && <a href={`mailto:${email}`} className={linkStyle}>{email}</a>}
          <a href={github} target="_blank" rel="noopener noreferrer" className={linkStyle}>
            {github.replace('https://', '')}
          </a>
          {linkedin && (
            <a href={linkedin} target="_blank" rel="noopener noreferrer" className={linkStyle}>
              LinkedIn
            </a>
          )}
        </div>
        <div className="pt-4 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-sm border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            Print / Save PDF
          </button>
        </div>
      </header>

      <Section title="Summary">
        <p className="text-gray-600 dark:text-gray-400 leading-relaxed">{summary}</p>
      </Section>

      <Section title="Technical Skills">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {skills.map((skill) => (
            <div key={skill.category} className="p-3 rounded-lg border border-gray-200 dark:border-gray-800 break-inside-avoid">
              <h3 className="font-semibold text-sm mb-1">{skill.category}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">{skill.items}</p>
            </div>
          ))}
        </div>
      </Section>

      {experience.length > 0 && (
        <Section title="Experience">
          <div className="space-y-8">
            {experience.map((role) => (
              <Entry
                key={`${role.company} ${role.period}`}
                title={role.title}
                place={[role.company, role.location].filter(Boolean).join(' · ')}
                period={role.period}
              >
                <ul className="mt-2 space-y-1.5 list-disc pl-5 text-sm text-gray-600 dark:text-gray-400">
                  {role.highlights.map((highlight) => (
                    <li key={highlight}>{highlight}</li>
                  ))}
                </ul>
              </Entry>
            ))}
          </div>
        </Section>
      )}

      <Section title="Selected Work">
        <ul className="space-y-4">
          {work.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                {item.title}
              </Link>
              <p className="text-sm text-gray-600 dark:text-gray-400">{item.detail}</p>
            </li>
          ))}
        </ul>
      </Section>

      {education.length > 0 && (
        <Section title="Education">
          <div className="space-y-6">
            {education.map((item) => (
              <Entry key={item.degree} title={item.degree} place={item.school} period={item.period} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-2xl font-bold mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Entry({ title, place, period, children }: { title: string; place: string; period: string; children?: ReactNode }) {
  return (
    <div className="pl-6 border-l-2 border-gray-200 dark:border-gray-800">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-gray-600 dark:text-gray-400">{place}</p>
      <p className="text-sm text-gray-500 dark:text-gray-400">{period}</p>
      {children}
    </div>
  );
}
