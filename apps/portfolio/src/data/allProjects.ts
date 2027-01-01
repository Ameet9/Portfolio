import { dailyProjects, type ProjectCategory } from './dailyProjects';
import { projectsByArea } from './learningCategories';

export interface ListedProject {
  path: string;
  title: string;
  category: ProjectCategory;
  description: string;
  date?: string;
  stack: string[];
  concepts: string[];
}

const AREA_CATEGORY: Record<string, ProjectCategory> = {
  'system-design': 'System Design',
  react: 'React',
  vue: 'Vue',
  angular: 'Angular',
  python: 'Python',
  fastapi: 'Python',
  dsa: 'DSA',
};

const described = new Set(dailyProjects.map((p) => p.path));

/** Projects that only have a README (no hand-written entry in dailyProjects.ts). */
const fromReadmes: ListedProject[] = Object.entries(projectsByArea).flatMap(([area, projects]) =>
  projects
    .map((p) => ({ ...p, path: `learning/${area}/${p.id}` }))
    .filter((p) => !described.has(p.path) && area in AREA_CATEGORY)
    .map((p) => ({
      path: p.path,
      title: p.title,
      category: AREA_CATEGORY[area],
      description: p.desc,
      stack: [],
      concepts: [],
    })),
);

/** Every project in learning/: the detailed entries first (newest first), then the rest. */
export const allProjects: ListedProject[] = [...dailyProjects.slice().reverse(), ...fromReadmes];
