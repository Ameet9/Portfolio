# Implementation status

Route: `/system-design/book`, opened with the "Open the book course" button on `/system-design`.

| Feature | Status | Where |
| --- | --- | --- |
| Button on the System Design page | Done | `pages/SystemDesign.tsx` |
| Dashboard: progress, continue learning, weak topics, bookmarks, quiz scores | Done | `pages/book/BookHome.tsx` |
| 17 chapters, 94 lessons in book order | Done | `data/book/course.ts` |
| Lesson: concept, easy, Hinglish, examples, use, interview questions | Done | `pages/book/BookLesson.tsx` |
| Chapter navigation, contents list, previous and next, reading bar, bookmark, complete | Done | `pages/book/BookLesson.tsx` |
| Redrawn diagrams: click a part, step through | Done | `components/book/DiagramView.tsx` |
| 10 interactive tools and 3 before/after switches | Done | `components/book/widgets/` |
| 11 code labs that run in the browser | Done | `components/book/CodeLabView.tsx` |
| Quiz: choice, true/false, blank, match, order, scenario, with drag and drop | Done | `components/book/Quiz.tsx` |
| Assignments, flashcards, quick notes, definitions, question bank | Done | `pages/book/BookChapter.tsx`, `BookRevision.tsx` |
| Page index for all 269 pages | Done | `pages/book/BookCoverage.tsx` |
| Progress that follows you between devices | Not built | Needs accounts and a database |

## How it works

- Each chapter is a folder of plain data (`lessons.ts`, `diagrams.ts`, `practice.ts`). It is downloaded only when the chapter is opened.
- Progress is stored in `localStorage` under `book-course-progress`, so it stays in one browser.
- Code labs run in a Web Worker that stops after 3 seconds, so a loop cannot freeze the page.

## Checks

- `npm run verify:book` checks that every lesson, page, figure, diagram link and quiz answer is valid. Add `-- --write` to update `content-mapping.md`.
- Tested in Chromium: all 111 lesson and chapter pages at phone width in dark mode, all 142 quiz questions, saved progress, resume, code labs, search, failed downloads, damaged storage, and the existing pages.
- Not tested: Safari, Firefox, screen readers, and touch dragging on a real phone. Match and order questions also work without dragging.

## Known limits

- The theme button in the header does not change colours on `main`, for the whole site. The course follows the system setting until that is fixed.
