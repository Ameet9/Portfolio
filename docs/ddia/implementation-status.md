# Implementation status

Route: `/system-design/ddia`, opened with the "Open the data-intensive course" button on `/system-design`.

| Feature | Status | Where (in `apps/portfolio/src`) |
| --- | --- | --- |
| Second button on the System Design page | Done | `pages/SystemDesign.tsx` |
| 14 chapters, 109 lessons in book order, from the preface to the index | Done | `data/ddia/course.ts` |
| Dashboard, lessons, quizzes, flashcards, page index | Done, shared with the first course | `pages/book/`, `components/book/` |
| 177 diagrams, among them 10 interactive tools | Done | `data/ddia/chapters/*/diagrams.ts`, `components/book/widgets/` |
| 13 code labs that run in the browser | Done | `data/ddia/labs.ts` |
| Separate progress for each course | Done | `localStorage`, key `ddia-course-progress` |
| Progress that follows you between devices | Not built | Needs accounts and a database |

## One set of pages, several books

`pages/book/Book.tsx` takes a course: its index, assets, labs and a function that loads a chapter. `XuBook.tsx` and `DdiaBook.tsx` each pass their own. Pages read it with `useCourse()`.

To add a third book, create `data/<name>/` like `data/ddia/`, a page like `DdiaBook.tsx`, a route in `App.tsx`, a title in `lib/pageMeta.ts`, and add the folder name to `scripts/verify-book.mjs`.

## Checks

- `npm run verify:book` checks both courses: lessons, pages, figures, diagram links, arrows that cross boxes, and quiz answers. Add `-- --write` to update `content-mapping.md`.
- Every chapter and lesson page was opened in Chromium at phone width in dark mode and at desktop width. Every figure was looked at.
- Not tested: Safari, Firefox and screen readers.
