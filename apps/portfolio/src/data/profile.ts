// Everything personal that the site shows. Fill in the empty fields to publish them:
// the Resume and About pages hide whatever is missing, so a placeholder never goes live.
// Only add things that are true: this is a public CV.
import { GITHUB_URL } from '../lib/site';

export interface Role {
  title: string;
  company: string;
  /** For example "Jan 2024 – Present". */
  period: string;
  location?: string;
  highlights: string[];
}

export interface Degree {
  degree: string;
  school: string;
  period: string;
}

export interface Profile {
  name: string;
  title: string;
  location?: string;
  email?: string;
  github: string;
  linkedin?: string;
  summary: string;
  skills: { category: string; items: string }[];
  experience: Role[];
  education: Degree[];
}

export const profile: Profile = {
  name: 'Ameet',
  title: 'Senior Software Engineer',
  location: undefined,
  email: undefined,
  github: GITHUB_URL,
  linkedin: undefined,
  summary:
    'Senior Software Engineer working across React, Vue, Angular, TypeScript and Python/FastAPI, with a focus on system design, security and testing. This site is a working lab: every project listed links to its source code.',
  skills: [
    { category: 'Frontend', items: 'React, TypeScript, Vue 3, Angular, RxJS, Tailwind CSS, Vite' },
    { category: 'Backend', items: 'Python, FastAPI, Flask, Node.js, Express, REST APIs, WebSockets, gRPC' },
    { category: 'Data & messaging', items: 'PostgreSQL, Redis, SQLite, RabbitMQ' },
    { category: 'Cloud & DevOps', items: 'Docker, Kubernetes, Terraform, LocalStack, GitHub Actions, Vercel' },
    { category: 'Testing', items: 'pytest, Vitest, Karma, Playwright' },
    { category: 'Observability', items: 'OpenTelemetry, distributed tracing, metrics' },
  ],
  experience: [],
  education: [],
};
