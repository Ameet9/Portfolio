/**
 * Checks the book courses: every lesson has content, every reference resolves,
 * every PDF page and figure is covered, and every quiz answer is valid.
 *
 *   npm run verify:book             check only
 *   npm run verify:book -- --write  also rewrite content-mapping.md in docs/book and docs/ddia
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = `${app}/src`;

async function load(entry) {
  const result = await build({
    stdin: { contents: entry, resolveDir: src, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    logLevel: 'error',
  });
  const code = Buffer.from(result.outputFiles[0].text).toString('base64');
  return import(`data:text/javascript;base64,${code}`);
}

const logic = await load(`
  export * from './components/book/quizLogic';
  export * from './components/book/graphLayout';
  export * from './components/book/nodeStyles';
  export * from './data/book/assetKinds';
`);
const { assetLabel } = logic;

/** Folders in src/data and in docs, one for each course. */
for (const name of ['book', 'ddia']) await verify(name);

function checkGraph(d, where, fail) {
  const nodes = new Set(d.nodes.map((n) => n.split('|')[0]));
  if (nodes.size !== d.nodes.length) fail(where, 'two nodes share an id');
  for (const n of d.nodes) {
    const type = n.split('|')[3];
    if (!logic.nodeStyles[type]) fail(where, `unknown node type ${type}`);
  }
  for (const e of d.edges) {
    const ends = e.split('|')[0].split(/[>~=-]/);
    if (ends.length !== 2 || !ends.every((id) => nodes.has(id))) fail(where, `bad edge ${e}`);
  }
  for (const edge of logic.layoutGraph(d).edges)
    if (edge.hits.length) fail(where, `edge crosses ${edge.hits.join(', ')}`);
}

async function verify(name) {
  const { course, chapters, allLessons, bookAssets, labs } = await load(`
    export * from './data/${name}/course';
    export * from './data/${name}/assets';
    export * from './data/${name}/labs';
  `);

  const errors = [];
  const fail = (where, message) => errors.push(`${where}: ${message}`);
  const totals = {
    diagrams: 0,
    tables: 0,
    questions: 0,
    flashcards: 0,
    assignments: 0,
    interview: 0,
  };
  /** Asset id -> { lesson, as } */
  const covered = new Map();

  for (const chapter of chapters) {
    const dir = `./data/${name}/chapters/${chapter.id}`;
    const { lessons, diagrams, practice } = await load(`
      export { default as lessons } from '${dir}/lessons';
      export { default as diagrams } from '${dir}/diagrams';
      export { default as practice } from '${dir}/practice';
    `);
    const ids = chapter.lessons.map((l) => l.id);
    for (const id of ids) if (!lessons[id]) fail(chapter.id, `lesson ${id} has no content`);
    for (const id of Object.keys(lessons))
      if (!ids.includes(id)) fail(chapter.id, `content for unknown lesson ${id}`);

    const byId = new Map(diagrams.map((d) => [d.id, d]));
    if (byId.size !== diagrams.length) fail(chapter.id, 'two diagrams share an id');
    const used = new Set();

    for (const [id, lesson] of Object.entries(lessons)) {
      const where = `${chapter.id}/${id}`;
      const texts = [
        lesson.easy,
        lesson.hinglish,
        ...Object.values(lesson.examples),
        ...Object.values(lesson.use).flat(),
        ...lesson.key,
      ];
      if (texts.some((t) => !t?.trim())) fail(where, 'has an empty text');
      if (Object.keys(lesson.examples).length !== 4) fail(where, 'needs four examples');
      if (!lesson.interview.length || !lesson.key.length) fail(where, 'has an empty list');
      totals.interview += lesson.interview.length;

      const headings = lesson.concept.filter((b) => b.h).map((b) => b.h);
      if (new Set(headings).size !== headings.length) fail(where, 'repeats a heading');

      const cover = (asset, as) => covered.set(asset, { lesson: where, as });
      for (const block of lesson.concept) {
        const figures = block.fig ? [block.fig] : (block.compare ?? []);
        for (const fig of figures) {
          const diagram = byId.get(fig);
          if (!diagram) fail(where, `unknown diagram ${fig}`);
          used.add(fig);
          diagram?.figs?.forEach((f) => cover(f, `diagram \`${fig}\``));
        }
        if (block.table) {
          totals.tables++;
          const width = block.table.head.length;
          if (block.table.rows.some((r) => r.length !== width))
            fail(where, `table "${block.table.caption}" has uneven rows`);
        }
        const asset = block.table?.asset ?? block.asset;
        if (asset) asset.split(' ').forEach((a) => cover(a, block.table ? 'table' : 'code'));
      }
    }

    for (const d of diagrams) {
      totals.diagrams++;
      const where = `${chapter.id} diagram ${d.id}`;
      if (!used.has(d.id)) fail(where, 'is not used');
      if (d.kind === 'graph') checkGraph(d, where, fail);
    }

    totals.flashcards += practice.flashcards.length;
    totals.assignments += practice.assignments.length;
    for (const q of practice.quiz) {
      totals.questions++;
      const where = `${chapter.id} quiz "${q.q.slice(0, 50)}"`;
      if (!ids.includes(q.lesson)) fail(where, `unknown lesson ${q.lesson}`);
      if (!q.why) fail(where, 'has no explanation');
      if (q.o && !(q.a >= 0 && q.a < q.o.length)) fail(where, 'answer is out of range');
      if (q.o && new Set(q.o).size !== q.o.length) fail(where, 'repeats an option');
      if (q.items && new Set(q.items).size !== q.items.length) fail(where, 'repeats an item');
      const right =
        { mcq: q.a, scenario: q.a, tf: q.a, blank: q.a?.[0] }[q.t] ??
        (q.pairs ?? q.items).map((_, i) => i);
      if (!logic.isCorrect(q, right)) fail(where, 'does not accept its own answer');
      if (logic.isCorrect(q, logic.initialAnswer(q))) fail(where, 'is correct before answering');
    }
  }

  for (const asset of bookAssets)
    if (!covered.has(asset.id)) fail(`page ${asset.page}`, `${assetLabel(asset.id)} is not covered`);
  for (const id of covered.keys())
    if (!bookAssets.some((a) => a.id === id)) fail('assets', `unknown asset ${id}`);
  for (const key of Object.keys(labs))
    if (!allLessons.some((l) => l.key === key)) fail('labs', `unknown lesson ${key}`);

  const pageLessons = (page) => allLessons.filter((l) => l.pages[0] <= page && page <= l.pages[1]);
  const rows = [];
  for (let page = 1; page <= course.pdfPages; page++) {
    const lessons = pageLessons(page);
    if (!lessons.length) fail(`page ${page}`, 'has no lesson');
    const assets = bookAssets.filter((a) => a.page === page);
    for (const a of assets) {
      const at = covered.get(a.id)?.lesson;
      if (at && !lessons.some((l) => l.key === at)) fail(`page ${page}`, `${a.id} is in ${at}`);
    }
    const list = (items) => items.join('<br>') || '–';
    rows.push(
      `| ${page} | ${list(lessons.map((l) => `\`${l.key}\``))} | ${list(
        assets.map((a) => `${assetLabel(a.id)} → ${covered.get(a.id)?.as ?? 'MISSING'}`),
      )} | ${lessons.length && assets.every((a) => covered.has(a.id)) ? 'Covered' : 'MISSING'} |`,
    );
  }

  const inBook = Object.entries(logic.assetCounts(bookAssets))
    .map(([kind, n]) => `${n} ${kind === 'code' ? 'code samples' : `${kind}s`}`)
    .join(', ');
  const summary = [
    `${course.pdfPages} PDF pages, ${chapters.length} chapters, ${allLessons.length} lessons`,
    `in the book: ${inBook}`,
    `course: ${totals.diagrams} diagrams, ${totals.tables} tables, ${allLessons.length * 4} examples, ${Object.keys(labs).length} code labs`,
    `practice: ${totals.questions} quiz questions, ${totals.flashcards} flashcards, ${totals.assignments} assignments, ${totals.interview} interview questions`,
  ];
  console.log(`\n${course.title}\n${summary.join('\n')}`);

  if (errors.length) {
    console.error(`\n${errors.length} problems:\n${errors.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log('\nNo problems found.');
  }

  if (process.argv.includes('--write') && !errors.length) {
    const docs = resolve(app, `../../docs/${name}`);
    if (!existsSync(docs)) mkdirSync(docs, { recursive: true });
    writeFileSync(
      `${docs}/content-mapping.md`,
      `# Content mapping

Generated by \`npm run verify:book -- --write\` in \`apps/portfolio\`. Do not edit by hand.

${summary.map((line) => `- ${line}`).join('\n')}

"Covered" means that a lesson claims the page and that every figure, table and code
sample on it has a redrawn diagram, table or code block in that lesson.

| PDF page | Lesson | Figures, tables and code | Status |
| --- | --- | --- | --- |
${rows.join('\n')}
`,
    );
  }
}
