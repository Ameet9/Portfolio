# Senior Engineer Lab

> A complete public demonstration of how I think, learn, design, build, secure, test, deploy, observe, debug, optimize, scale and continuously improve software systems in the AI era.

## What Is This?

This is NOT a simple developer portfolio. It is a comprehensive:
- **Senior Software Engineer Portfolio** — showcasing real engineering work
- **Engineering Learning Laboratory** — deep technical learning material
- **Project Showcase** — 10 flagship projects demonstrating production engineering
- **Technical Knowledge Base** — connected engineering knowledge graph
- **Interview Preparation** — comprehensive senior-level interview notes

## Technology Stack

| Category | Technologies |
|----------|-------------|
| Frontend | React, TypeScript, Vue.js, React Router, TanStack Query, Vite |
| Backend | Python, FastAPI, Node.js, Express |
| Databases | PostgreSQL, MongoDB, Redis, Supabase, Firebase |
| Cloud | GCP (Cloud Run, Cloud SQL, Pub/Sub, Cloud Storage, Secret Manager, IAM) |
| DevOps | Docker, Terraform, GitHub Actions, CI/CD |
| AI | LLMs, RAG, Agents, MCP, Vector Search, Evaluation |
| Testing | Vitest, React Testing Library, Playwright, pytest |
| Observability | OpenTelemetry, GCP Monitoring, Structured Logging |

## Projects

1. **Enterprise SaaS Platform** — Full-stack fundamentals with auth, RBAC, CRUD, background jobs
2. **Real-Time Collaboration Platform** — WebSockets, concurrency, distributed state
3. **E-Commerce / Marketplace** — Transactions, idempotency, eventual consistency
4. **Distributed Job Processing** — Queues, workers, retries, dead-letter queues
5. **Analytics Platform** — Data modeling, aggregation, OLTP vs analytics
6. **AI Engineering Knowledge Platform** — RAG, citations, evaluation, observability
7. **AI Software Engineering Agent** — Agent orchestration, tools, MCP, memory
8. **Multi-Tenant SaaS** — Tenant isolation, feature flags, usage limits
9. **Cloud-Native Production System** — Docker, Cloud Run, Terraform, full observability
10. **System Design Playground** — Interactive system design case studies

## Learning Laboratory

Small, tested build-to-learn projects live in [`learning/`](learning/README.md) (index of every project with a one-line summary).
Each has its own README stating how to run it, what was **measured**, and what was **not** verified.
Interview Q&A for these projects is on the site's Interview page and mirrored as Markdown in [`docs/interview/`](docs/interview/) (`qa-*.md`).
Both the index and the Q&A files are generated (`apps/portfolio/scripts/gen-docs.mjs`) so they stay in sync with the source.

The site also has a [System Design Interview course](docs/book/implementation-status.md) at `/system-design/book`, with lessons, diagrams and quizzes based on Alex Xu's book.

## Repository Structure

```text
portfolio/
├── projects/
│   ├── project-01-enterprise-saas/
│   ├── project-02-real-time-collab/
│   └── ...
├── knowledge/
├── interview-prep/
├── infrastructure/
├── .github/
├── README.md
└── CONTRIBUTING.md
```

## Engineering Philosophy

- Optimize for depth, engineering judgment, correctness, maintainability, security, reliability, scalability, observability, performance, documentation, trade-off awareness
- NOT optimizing for number of repos, number of technologies, flashy animations, AI-generated code, artificial complexity

## Project Maturity Model

- **Level 1: Prototype** — Quick proof of concept, happy path only
- **Level 2: Engineering** — Tests, CI/CD, linting, basic documentation
- **Level 3: Production** — Security, observability, performance, comprehensive docs
- **Level 4: Scale** — Load testing, profiling, high availability, disaster recovery
- **Level 5: Expert** — Advanced optimizations, custom tooling, open-source ready

## Knowledge Levels

- **Level 1: Awareness** — Know what it is and when to use it
- **Level 2: Beginner** — Can follow tutorials and build simple things
- **Level 3: Intermediate** — Can build features independently, understands core concepts
- **Level 4: Advanced** — Deep understanding of internals, performance, debugging
- **Level 5: Production** — Can operate systems securely and reliably at scale
- **Level 6: Senior** — Architectural judgment, mentoring, cross-cutting concerns
- **Level 7: Expert** — Industry-leading knowledge, driving innovation

## Development Workflow

1. Design & Plan (ADRs, Architecture)
2. Branch & Build (TDD, Code)
3. Review & Refine (CI/CD, PRs)
4. Deploy & Observe (Monitoring, Logs)
5. Learn & Document (Post-mortems, Knowledge Base)

## Documentation

Every project contains: README.md, ARCHITECTURE.md, API.md, SECURITY.md, PERFORMANCE.md, TESTING.md, DEPLOYMENT.md, OBSERVABILITY.md, CHANGELOG.md, and ADR/.

## Getting Started

### Prerequisites
- Node.js (v20+)
- Python (3.11+)
- Docker

### Installation
```bash
git clone <repo-url>
cd portfolio
```

### Development
```bash
# See individual project folders for setup
```

### Testing
```bash
# See individual project folders for tests
```

### Deployment
```bash
# Deployed via Terraform (see infrastructure/)
```

## Roadmap

1. **Phase 1**: Foundation & Repository Structure
2. **Phase 2**: Enterprise SaaS Platform
3. **Phase 3**: Real-Time Collaboration
4. **Phase 4**: E-Commerce / Marketplace
5. **Phase 5**: Distributed Job Processing
6. **Phase 6**: Analytics Platform
7. **Phase 7**: AI Engineering Knowledge Platform
8. **Phase 8**: AI Software Engineering Agent
9. **Phase 9**: Multi-Tenant SaaS
10. **Phase 10**: Cloud-Native Production System
11. **Phase 11**: System Design Playground
12. **Phase 12**: Technical Knowledge Base
13. **Phase 13**: Interview Preparation Materials
14. **Phase 14**: Documentation & Polish
15. **Phase 15**: Public Release

## License

MIT

## Contact

[Placeholder Contact]
