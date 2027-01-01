import projectData from './learningProjects.json';

export interface LearningProject {
  id: string;
  title: string;
  desc: string;
  hasReadme: boolean;
}

export const projectsByArea: Record<string, LearningProject[]> = projectData;

export interface LearningCategoryInfo {
  id: string;
  name: string;
  icon: string;
}

export const learningCategories: LearningCategoryInfo[] = [
  { id: 'javascript', name: 'JavaScript', icon: '📜' },
  { id: 'react', name: 'React', icon: '⚛️' },
  { id: 'vue', name: 'Vue', icon: '💚' },
  { id: 'angular', name: 'Angular', icon: '🅰️' },
  { id: 'python', name: 'Python', icon: '🐍' },
  { id: 'system-design', name: 'System Design', icon: '🏗️' },
  { id: 'dsa', name: 'Data Structures & Algorithms', icon: '🧮' },
  { id: 'typescript', name: 'TypeScript', icon: '🔷' },
  { id: 'databases', name: 'Databases', icon: '🗄️' },
  { id: 'fastapi', name: 'FastAPI', icon: '⚡' },
  { id: 'postgresql', name: 'PostgreSQL', icon: '🐘' },
  { id: 'mongodb', name: 'MongoDB', icon: '🍃' },
  { id: 'redis', name: 'Redis', icon: '🔴' },
  { id: 'security', name: 'Security', icon: '🔒' },
  { id: 'cloud', name: 'Cloud & DevOps', icon: '☁️' },
  { id: 'ai', name: 'AI Engineering', icon: '🤖' },
  { id: 'testing', name: 'Testing', icon: '🧪' },
  { id: 'performance', name: 'Performance', icon: '🚀' },
  { id: 'observability', name: 'Observability', icon: '📊' },
];

/** Files in learning/javascript, without the .md extension. */
export const jsTopics = [
  { id: '01', title: 'Execution Context & Call Stack', path: '01-execution-context-call-stack' },
  { id: '02', title: 'The Event Loop', path: '02-event-loop' },
  { id: '03', title: 'Promises & Microtasks', path: '03-promises' },
  { id: '04', title: 'Async / Await', path: '04-async-await' },
  { id: '05', title: 'Closures & Scope Chain', path: '05-closures-scope' },
  { id: '06', title: 'Hoisting', path: '06-hoisting' },
  { id: '07', title: 'Prototypes & Prototype Chain', path: '07-prototypes' },
  { id: '08', title: 'this, bind, call, apply', path: '08-this-bind-call-apply' },
  { id: '09', title: 'Modules (ESM vs CJS)', path: '09-modules' },
  { id: '10', title: 'Generators & Iterators', path: '10-generators-iterators' },
  { id: '11', title: 'Symbols', path: '11-symbols' },
  { id: '12', title: 'WeakMap & WeakSet', path: '12-weakmap-weakset' },
  { id: '13', title: 'Garbage Collection', path: '13-garbage-collection' },
  { id: '14', title: 'Browser APIs', path: '14-browser-apis' },
  { id: '15', title: 'Concurrency Patterns', path: '15-concurrency-patterns' },
  { id: '16', title: 'Debouncing & Throttling', path: '16-debouncing-throttling' },
];

/** "16 notes", "43 projects", or null when nothing has been written yet. */
export function categoryCount(id: string): string | null {
  if (id === 'javascript') return `${jsTopics.length} notes`;
  const count = projectsByArea[id]?.length ?? 0;
  return count ? `${count} project${count === 1 ? '' : 's'}` : null;
}
