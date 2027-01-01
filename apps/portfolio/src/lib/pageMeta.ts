export const SITE_NAME = 'Senior Engineer Lab';

interface PageMeta {
  title: string;
  description: string;
}

const HOME: PageMeta = {
  title: SITE_NAME,
  description:
    'Portfolio and engineering lab: hands-on projects in system design, frontend, Python and algorithms, with source code and interview notes.',
};

const PAGES: Record<string, PageMeta> = {
  projects: { title: 'Projects', description: 'Search every hands-on build: system design, React, Vue, Angular, Python and DSA, each with source code.' },
  crawl: { title: 'Crawl Finder', description: 'Crawl a website and find images, links, headings, text or metadata on every page. Runs online.' },
  learning: { title: 'Engineering Notebook', description: 'Technical notes and practice projects by technology.' },
  interview: { title: 'Interview Preparation', description: 'Senior-level interview questions and answers taken from real project work.' },
  'system-design': { title: 'System Design', description: 'System design case studies with working code, architecture and trade-offs.' },
  resume: { title: 'Resume', description: 'Resume: skills and selected work.' },
  about: { title: 'About', description: 'About this engineering lab and how it is built.' },
};

/** Book courses, by the path segment after /system-design. */
const COURSES: Record<string, PageMeta> = {
  book: {
    title: 'System Design Interview Course',
    description: 'Lessons, diagrams, quizzes and flashcards based on the System Design Interview book by Alex Xu.',
  },
  ddia: {
    title: 'Data-Intensive Applications Course',
    description: 'Lessons, diagrams, quizzes and flashcards based on Designing Data-Intensive Applications by Martin Kleppmann.',
  },
};

/** Title and description for a route, chosen by the first path segment (each book course has its own). */
export function pageMeta(pathname: string): PageMeta {
  const [section, subsection] = pathname.split('/').filter(Boolean);
  if (!section) return HOME;
  const page = (section === 'system-design' && COURSES[subsection]) || PAGES[section];
  if (!page) return { title: `Page not found · ${SITE_NAME}`, description: HOME.description };
  return { title: `${page.title} · ${SITE_NAME}`, description: page.description };
}
