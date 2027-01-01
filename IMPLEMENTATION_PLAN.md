# Implementation plan

What is left after the 2026-12-26 audit, in order. Finished work is in [CHANGELOG.md](CHANGELOG.md).

| # | Task | Needs | Complexity | How |
|---|---|---|---|---|
| 1 | Publish the real resume | Owner: roles, dates, education, email, LinkedIn | Low | Fill in `apps/portfolio/src/data/profile.ts`; sections appear when they have content. Update `docs/resume.md`, which is still a template |
| 2 | Error tracking | Owner: provider account | Low | Report from `componentDidCatch` in `ErrorBoundary.tsx`; add the provider's host to `connect-src` in `vercel.json` |
| 3 | Exact crawl limits | Owner: Redis/KV store | Medium | Replace `takeIpSlot` and `running` in `projects/crawl-finder/server/src/online.ts` with counters that expire in the store; keep the in-memory version as the fallback |
| 4 | Remove the crawler's audit warnings | A Cheerio release using domutils 4 | Low | Upgrade Cheerio, drop the `parse5` override in `projects/crawl-finder/package.json`, run its tests |
| 5 | Show JavaScript notes on the site | – | Medium | Load each Markdown file as its own chunk; extend `AnswerText` with headings, or add a Markdown library |
| 6 | Custom domain and preview image | Owner: domain | Low | Add it in Vercel; update `public/robots.txt`, `public/sitemap.xml` and README |
| 7 | CI for `learning/` | – | Medium | One job per area; install each project's `requirements.txt` or `package.json` |
| 8 | First flagship project | Owner: choose one | High | Write a spec, then build on `services/api` (database, migrations, auth). Several weeks each; do one at a time |
