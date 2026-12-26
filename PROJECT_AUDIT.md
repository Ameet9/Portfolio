# Project audit

Audited 2026-12-26 at commit `0237c42`, by reading the site, crawler, API, CI and docs, and running them. The 130 projects in `learning/` were checked through their links, READMEs and tests, not reviewed line by line.

## What this is

A public portfolio for a senior engineer, aimed at hiring managers and other engineers. Visitors browse projects, case studies, notes and interview answers, and can run a real website crawler.

| Part | Technology | State |
|---|---|---|
| Site (`apps/portfolio`) | React 18, TypeScript, React Router, Vite, Tailwind CSS 4 | Live on Vercel |
| Crawl function (`apps/portfolio/api/crawl.ts`) | Vercel Function, streams NDJSON | Live |
| Crawl Finder (`projects/crawl-finder`) | Node, Express, Cheerio, Playwright; React client | Works locally; its engine powers the function |
| API service (`services/api`) | FastAPI | Health endpoint only; not deployed, nothing calls it |
| `learning/` | Python, React, Vue, Angular and others | 130 projects, 16 JavaScript notes |

**No database, login, admin panel, file upload or payment exists**, so those parts of the audit do not apply. The only third-party services are Vercel and GitHub.

## How it works

1. Vercel serves the static build. Any path that is not a file, `/api/` or `/assets/` returns `index.html`, and React Router picks the page. Each page is a separate download.
2. Page content is TypeScript and JSON in `src/data/`. `npm run gen:learning` builds the project list from the READMEs in `learning/`.
3. On `/crawl`, the page sends `POST /api/crawl`. The function validates the request, checks the address is public, applies rate limits, crawls, and streams each event back. The page shows results as they arrive and exports CSV or JSON in the browser. Nothing is stored.

## Findings and what was done

### Critical

| Finding | Fix |
|---|---|
| A crawled page with deeply nested tags froze the public crawl function: 100,000 nested tags (500 KB) blocked it for more than 60 s, and neither Stop nor the time budget could interrupt it | Parsing stops at 512 levels, in about 3 ms |
| The live resume showed "[Your Name]", "[Company Name]" and "your.email@example.com", with work-history claims that had no employer or date | Resume shows only what is filled in in `profile.ts`; the unattributed claims are off the page. **Real details are still needed** |

### High

| Finding | Fix |
|---|---|
| No menu on phones: other pages could only be reached through links in the page | Phone menu |
| The theme button did nothing; pages followed the system theme only | Tailwind's dark styles now follow the button |
| Case studies and projects said "click for the source" but had no links; all 68 listed projects showed a path as plain text | Every project and case study links to its code |
| GitHub links went to `github.com` and to a different account (`/ameet`); the LinkedIn link was a guess | Correct GitHub link; LinkedIn hidden until provided |
| 62 of 130 projects were missing from the Projects page | All are listed, with search and filters |
| Interview answers lost tables and code formatting, showed raw LaTeX, and one question was in a category with no button | Proper formatting; category added |
| Vulnerable packages in the site (16 advisories, 2 critical) | Upgraded; `npm audit` reports 0 |

### Medium

| Finding | Fix |
|---|---|
| Ten flagship projects shown as "production-grade" prototypes; none exists | Labelled as planned, on the site and in the README |
| Databases page linked to five GitHub folders that do not exist (404), and FlagForge to one | Generator only lists folders in git |
| Hand-typed counts were wrong (65 projects, 134 questions; "5 days active") | Counts are generated and tested |
| Duplicate ids and two case studies and one question written twice | Removed; uniqueness is tested |
| Navigating kept the old scroll position, and every page had the same title | Starts at the top; per-page titles |
| A crash took down the whole site, menu included, and showed the raw error | Contained to the page; clear message |
| `npm run lint` could not run, and the site had no tests | Lint config, 31 unit tests, 48 browser checks, all in CI |
| No security headers | Content Security Policy and others in `vercel.json` |
| Trie project: tests could not be imported, and `delete()` returned "not found" for words it had deleted | Both fixed |
| Optimistic Comments project: had test files but no way to run them | Test runner added; 10 pass |
| API could start in production with the public default secret; its Docker image contained development tools | Startup refuses it; runtime packages only |
| Text contrast below WCAG AA, results not reachable by keyboard | Fixed; checked automatically in both themes |

### Low

Sideways scrolling on phones (Projects, JavaScript notes), theme flash on load, no favicon, sitemap or robots.txt, unused packages (TanStack Query; seven API packages): fixed.

## Remaining risks

* **Crawler rate limits are per server instance**, so a determined visitor can exceed them. Limits per crawl still apply.
* **`npm audit` still reports 6 advisories in Crawl Finder**, all from Cheerio's dependencies, with no compatible fix released. They concern very deep documents, which are now refused before those libraries search them, and long selectors, which are capped at 200 characters.
* **Unknown URLs return status 200** with a "Page not found" page, as is usual for single-page sites.
* No secrets were found in the repository by pattern search, and no `.env` file was ever committed.

## Page by page

| Page | Result |
|---|---|
| Home | Works; counts generated |
| Projects | Works: 130 projects, search, filters, source links |
| Crawl | Works: tested with real crawls of the bundled sample site, refusal of private addresses, and CSV export |
| Learning and categories | Works: 7 areas with content; 12 planned topics named, not linked |
| Interview | Works: 143 answers, search, filters |
| System Design | Works: 19 case studies |
| Resume | **Needs the owner's details**; prints cleanly |
| About | Works |

## Suggestions, by priority

1. **Essential before sharing widely:** real resume details.
2. **Important:** error tracking; a shared store for crawl limits.
3. **Optional:** read the JavaScript notes on the site instead of GitHub; custom domain; social preview image; CI for `learning/`; the first flagship project.
