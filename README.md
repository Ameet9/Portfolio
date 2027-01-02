# Senior Engineer Lab

A portfolio site and the working code behind it: 234 small projects in system design, React, Vue, Angular, Python and algorithms, a website crawler you can run online, 16 JavaScript notes and 348 interview answers.

**Live site:** https://portfolio-theta-virid-50.vercel.app

## What is here

| Path | What it is |
|---|---|
| `apps/portfolio/` | The site: React, TypeScript, Vite, Tailwind CSS, deployed on Vercel |
| `apps/portfolio/api/crawl.ts` | Vercel Function that runs Crawl Finder online |
| `projects/crawl-finder/` | Crawl Finder: crawler engine, API and local web app |
| `learning/` | The 234 projects by area, plus the JavaScript notes; each project has its own README |
| `services/api/` | FastAPI skeleton with a health endpoint, not deployed or used yet |
| `docs/` | Decision records, curriculum and interview notes |

Ten larger flagship projects are planned and not started; see the [roadmap](TASKS.md).

The site also has a [System Design Interview course](docs/book/implementation-status.md) at `/system-design/book`, with lessons, diagrams and quizzes based on Alex Xu's book, and a [Data-Intensive Applications course](docs/ddia/implementation-status.md) at `/system-design/ddia`, based on Martin Kleppmann's book.

## Run it

Needs Node.js 22.12+ (and Python 3.12+ for the API service).

```bash
cd apps/portfolio
npm ci
npm run dev            # http://localhost:5173

# Optional: the crawl page needs the crawler running too
cd projects/crawl-finder && npm ci && npm run dev
```

## Test it

```bash
cd apps/portfolio
npm run lint && npm test && npm run build
npx playwright install chromium && npm run test:e2e   # browser and accessibility tests

cd projects/crawl-finder && npm run typecheck && npm test

cd services/api && pip install -e ".[dev]" && ruff check . && mypy app/ && pytest
```

## Update the content

* **Resume, email, LinkedIn:** `apps/portfolio/src/data/profile.ts`. Empty fields stay hidden.
* **New project in `learning/`:** add its folder with a README, `git add` it, then run `npm run gen:learning` in `apps/portfolio`. It then appears on the Projects and Learning pages. For a richer card, add it to `src/data/dailyProjects.ts`.
* **Interview answers and case studies:** `src/data/interviewQuestions.ts` and `src/data/caseStudies.ts`, then `npm run gen:learning` to update the counts.
* **Generated Markdown:** `node scripts/gen-docs.mjs` rebuilds the [project index](learning/README.md) and the `qa-*.md` files in [`docs/interview/`](docs/interview/).
* **Book courses:** content is in `src/data/book/` and `src/data/ddia/`; run `npm run verify:book -- --write` after changing either.

## Deploy

Vercel builds every push and deploys `main` to production. The Vercel project's root directory is `apps/portfolio`, with "Include files outside the root directory" on. No secrets are needed.

## Engineering Philosophy

- Optimize for depth, engineering judgment, correctness, maintainability, security, reliability, scalability, observability, performance, documentation, trade-off awareness
- NOT optimizing for number of repos, number of technologies, flashy animations, AI-generated code, artificial complexity

## More

[Audit](PROJECT_AUDIT.md) · [Tasks](TASKS.md) · [Plan](IMPLEMENTATION_PLAN.md) · [Testing](TESTING_REPORT.md) · [Performance](PERFORMANCE_REPORT.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Architecture](ARCHITECTURE.md)
