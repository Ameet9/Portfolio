import { useDeferredValue, useMemo, useState } from 'react';
import FilterBar from '../components/FilterBar';
import { allProjects, type ListedProject } from '../data/allProjects';
import type { ProjectCategory } from '../data/dailyProjects';
import { flagshipProjects } from '../data/flagshipProjects';
import { useQueryParam } from '../hooks/useQueryParam';
import { matchesQuery } from '../lib/search';
import { sourceUrl } from '../lib/site';

const PAGE_SIZE = 24;

const categoryStyles: Record<ProjectCategory, string> = {
  'System Design': 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
  React: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-300',
  Vue: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
  Angular: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
  Python: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  DSA: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
};

const categories = Object.keys(categoryStyles) as ProjectCategory[];

const searchTexts = (p: ListedProject) => [p.title, p.category, p.description, ...p.stack, ...p.concepts];

export default function Projects() {
  const [search, setSearch] = useQueryParam('q');
  const [categoryParam, setCategory] = useQueryParam('category');
  const active = categories.find((c) => c === categoryParam) ?? 'All';
  const [shown, setShown] = useState(PAGE_SIZE);

  const query = useDeferredValue(search);
  const matching = useMemo(() => allProjects.filter((p) => matchesQuery(query, searchTexts(p))), [query]);
  const projects = active === 'All' ? matching : matching.filter((p) => p.category === active);
  const options = [
    { value: 'All' as const, count: matching.length },
    ...categories.map((value) => ({ value, count: matching.filter((p) => p.category === value).length })),
  ];

  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold mb-2">Projects</h1>
          <p className="text-gray-600 dark:text-gray-400">
            {allProjects.length} hands-on projects in system design, frontend, Python and algorithms. Each one
            demonstrates a concept in working code and links to its source.
          </p>
        </div>

        <FilterBar
          label="Search projects"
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
          {projects.length === 0
            ? 'No projects match. Try a different word or category.'
            : `Showing ${Math.min(shown, projects.length)} of ${projects.length}`}
        </p>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.slice(0, shown).map((project) => (
            <ProjectCard key={project.path} project={project} />
          ))}
        </div>

        {projects.length > shown && (
          <button
            type="button"
            onClick={() => setShown(shown + PAGE_SIZE)}
            className="px-5 py-2.5 border border-gray-300 dark:border-gray-700 font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            Show more ({projects.length - shown} left)
          </button>
        )}
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold mb-2">Planned flagship projects</h2>
          <p className="text-gray-600 dark:text-gray-400">
            Larger systems on the roadmap. These are not built yet; the projects above cover many of their building
            blocks.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {flagshipProjects.map((project) => (
            <article key={project.id} className="p-5 rounded-xl border border-dashed border-gray-300 dark:border-gray-700">
              <div className="flex items-start justify-between gap-4 mb-2">
                <h3 className="font-semibold">{project.title}</h3>
                <span className="shrink-0 px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                  Planned
                </span>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{project.description}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{project.stack.join(' · ')}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function ProjectCard({ project }: { project: ListedProject }) {
  return (
    <article className="min-w-0 p-5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 transition-colors flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 text-base font-semibold leading-snug break-words">{project.title}</h2>
        <span className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium ${categoryStyles[project.category]}`}>
          {project.category}
        </span>
      </div>

      {project.date && <p className="text-xs text-gray-500 dark:text-gray-400">{project.date}</p>}

      <p className="text-sm text-gray-600 dark:text-gray-400 flex-1">{project.description}</p>

      {project.concepts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {project.concepts.map((c) => (
            <span key={c} className="px-1.5 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
              {c}
            </span>
          ))}
        </div>
      )}

      {project.stack.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-gray-100 dark:border-gray-800">
          {project.stack.map((tech) => (
            <span
              key={tech}
              className="px-2 py-0.5 text-xs rounded-md bg-gray-50 dark:bg-gray-900 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700"
            >
              {tech}
            </span>
          ))}
        </div>
      )}

      <a
        href={sourceUrl(project.path)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View code: ${project.title}`}
        className="self-start text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
      >
        View code →
      </a>
    </article>
  );
}
