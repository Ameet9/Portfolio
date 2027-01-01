// ─── Flagship Projects ────────────────────────────────────────────────────────
export interface FlagshipProject {
  id: string;
  title: string;
  stack: string[];
  description: string;
}

/** Planned work: none of these is built yet (see TASKS.md). */
export const flagshipProjects: FlagshipProject[] = [
  {
    id: 'enterprise-saas',
    title: 'Enterprise SaaS Platform',
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'Redis'],
    description: 'Full-stack fundamentals with authentication, RBAC, dashboard, CRUD, background jobs, and CI/CD.',
  },
  {
    id: 'realtime-platform',
    title: 'Real-Time Collaboration Platform',
    stack: ['React', 'TypeScript', 'FastAPI', 'WebSockets', 'Redis'],
    description: 'WebSocket-based real-time architecture with presence, rooms, messaging, and concurrency handling.',
  },
  {
    id: 'marketplace',
    title: 'E-Commerce / Marketplace',
    stack: ['React', 'TypeScript', 'Python', 'PostgreSQL', 'Redis', 'GCP'],
    description: 'Transactions, idempotency, eventual consistency, and distributed workflows.',
  },
  {
    id: 'job-processing',
    title: 'Distributed Job Processing',
    stack: ['Python', 'Redis', 'PostgreSQL'],
    description: 'Queue-based job system with workers, retries, dead-letter queues, and monitoring.',
  },
  {
    id: 'analytics-platform',
    title: 'Analytics Platform',
    stack: ['React', 'TypeScript', 'Python', 'PostgreSQL', 'MongoDB'],
    description: 'Event collection, dashboards, aggregation, and OLTP vs analytics data modeling.',
  },
  {
    id: 'ai-knowledge-platform',
    title: 'AI Engineering Knowledge Platform',
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'pgvector'],
    description: 'RAG pipeline with document ingestion, citations, evaluation, and cost tracking.',
  },
  {
    id: 'ai-engineering-agent',
    title: 'AI Software Engineering Agent',
    stack: ['Python', 'FastAPI', 'LLM', 'MCP'],
    description: 'Agent with tool calling, planning, memory, human-in-the-loop, and observability.',
  },
  {
    id: 'multi-tenant-saas',
    title: 'Multi-Tenant SaaS',
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL'],
    description: 'Tenant isolation, feature flags, API keys, usage limits, and billing abstraction.',
  },
  {
    id: 'cloud-native-platform',
    title: 'Cloud-Native Production System',
    stack: ['Docker', 'Cloud Run', 'Terraform', 'PostgreSQL', 'Redis'],
    description: 'Complete production deployment with CI/CD, IaC, observability, and autoscaling.',
  },
  {
    id: 'system-design-playground',
    title: 'System Design Playground',
    stack: ['Architecture', 'System Design'],
    description: 'Interactive system design case studies with architecture diagrams and trade-off analysis.',
  },
];
