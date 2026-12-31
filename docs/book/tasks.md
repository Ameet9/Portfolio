# Tasks

## Done

- [x] Read all 269 pages and list every figure, table and code sample
- [x] Split the book into 17 chapters and 94 lessons
- [x] Write lessons, examples, Hinglish explanations and interview questions
- [x] Redraw all figures and add interactive tools
- [x] Build the dashboard, lesson, chapter, revision and page index pages
- [x] Add the button to the System Design page
- [x] Check coverage with `npm run verify:book`
- [x] Test in a browser

## Open

- [ ] Ask a fluent Hinglish reader to review the tone
- [ ] Try drag and drop on a real phone
- [ ] Save progress on a server, if the site gets accounts

## Add or change content

1. Edit the chapter in `apps/portfolio/src/data/book/chapters/<chapter>/`. The formats are described in `src/data/book/types.ts`.
2. For a new lesson, add it to `src/data/book/course.ts` too.
3. Run `npm run verify:book -- --write`.
