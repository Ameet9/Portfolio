# Changelog

## 2027-01-02: learning projects, Dec 26 - Jan 2

- New projects, each with tests, a README that separates what was verified from what was not, and interview answers: WindowGuard, SLO burn-rate alerter, HedgeRunner, JitterLab, DedupeGate, SlimBuild (Dockerfile lint only; no image was built), RankFinder, PalinCore, SmoothFilter, DeferDash, plus the DSA set for Dec 15-31.
- MiniRedis gained `DECRBY`.
- 234 projects and 348 interview answers in total.

## Unreleased: data-intensive applications course

- Second book course at `/system-design/ddia`, based on *Designing Data-Intensive Applications*: 14 chapters, 109 lessons, 177 diagrams, 156 quiz questions.
- The course pages now work for several books. Progress is kept apart for each.
- Steps inside one actor in a sequence diagram are drawn as a small loop.

## 2027-01-01: book course and audit merged

- System Design Interview course at `/system-design/book`, opened from the System Design page.
- The Content Security Policy allows blob workers, which the course's code labs need.
- All 228 projects are listed on the Projects page, including FastAPI ones, and the 193 interview answers added since the audit moved to `src/data/interviewQuestions.ts`.

## 2026-12-26: audit and production readiness

### Fixed
- Theme button, phone menu, dead and wrong links, scroll position on navigation, sideways scrolling on phones.
- Interview answers: tables, code blocks, bold, nested lists and formulas display correctly; Python has its own filter.
- Crash messages stay inside the page and no longer show raw error text.
- Crawl results can be opened from the keyboard; text contrast meets WCAG AA in both themes.
- `learning/dsa/trie`: `delete()` reports success correctly and its tests run.
- `learning/react/optimistic-comments`: its tests had no test runner; `npm test` now runs them.

### Added
- Search and category filters on Projects and Interview, kept in the URL.
- All 130 projects on the Projects page, each linked to its source.
- Per-page titles, favicon, sitemap, robots.txt, skip link, print styles for the resume.
- Unit tests (Vitest), browser and accessibility tests (Playwright, axe), working ESLint config.
- CI jobs for lint, tests, dependency audit and Crawl Finder.

### Changed
- The resume comes from `src/data/profile.ts` and hides empty fields. Placeholder names and work-history claims without an employer were removed from the page (the template is still in `docs/resume.md`), and skills list only what the repository demonstrates.
- Flagship projects are labelled as planned.
- Page content moved from components to `src/data/`; counts are generated.
- Upgraded React Router 6 to 7 and Vite 5 to 6. Development now needs Node 22.12 or later.
- README describes what exists.

### Security
- The crawler refuses pages nested more than 512 elements deep, which could freeze the public function.
- Security headers, including a Content Security Policy.
- The API refuses to start in production with the default `SECRET_KEY`; its Docker image has no development tools.

### Removed
- Unused packages: TanStack Query, and SQLAlchemy, Alembic, asyncpg, redis, python-jose, passlib and python-multipart from the API skeleton. Add them back with the feature that needs them.
- Two case studies and one interview answer that duplicated others.
