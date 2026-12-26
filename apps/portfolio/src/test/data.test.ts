// Guards the content: every link must point at something in the repository, and counts must be real.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { allProjects } from '../data/allProjects';
import { caseStudies, patternStyles } from '../data/caseStudies';
import { dailyProjects } from '../data/dailyProjects';
import { qas } from '../data/interviewQuestions';
import { jsTopics, learningCategories, projectsByArea } from '../data/learningCategories';
import siteStats from '../data/siteStats.json';

const repo = resolve(process.cwd(), '../..');
const unique = (values: string[]) => expect(values.filter((v, i) => values.indexOf(v) !== i)).toEqual([]);

test('every linked project folder exists', () => {
  const paths = [...allProjects.map((p) => p.path), ...caseStudies.map((c) => c.path)];
  expect(paths.filter((p) => !existsSync(resolve(repo, p)))).toEqual([]);
});

test('every JavaScript note exists', () => {
  const missing = jsTopics.filter((t) => !existsSync(resolve(repo, `learning/javascript/${t.path}.md`)));
  expect(missing).toEqual([]);
});

test('the project list matches the learning folder (run npm run gen:learning)', () => {
  const onDisk = readdirSync(resolve(repo, 'learning'), { withFileTypes: true })
    .filter((area) => area.isDirectory() && area.name !== 'javascript')
    .flatMap((area) =>
      readdirSync(resolve(repo, 'learning', area.name), { withFileTypes: true })
        .filter((d) => d.isDirectory() && readdirSync(resolve(repo, 'learning', area.name, d.name)).length > 0)
        .map((d) => `${area.name}/${d.name}`),
    );
  const listed = Object.entries(projectsByArea).flatMap(([area, ps]) => ps.map((p) => `${area}/${p.id}`));
  expect(listed.sort()).toEqual(onDisk.sort());
});

test('every learning area has a page, and every project is listed once', () => {
  const known = learningCategories.map((c) => c.id);
  expect(Object.keys(projectsByArea).filter((area) => !known.includes(area))).toEqual([]);
  unique(allProjects.map((p) => p.path));
  expect(allProjects).toHaveLength(Object.values(projectsByArea).flat().length);
});

test('ids are unique', () => {
  unique(qas.map((q) => q.id));
  unique(dailyProjects.map((p) => p.id));
  unique(caseStudies.map((c) => c.id));
  unique(caseStudies.map((c) => c.path));
});

test('every case study pattern has a colour', () => {
  expect(caseStudies.filter((c) => !(c.pattern in patternStyles)).map((c) => c.pattern)).toEqual([]);
});

test('published counts are the real counts (run npm run gen:learning)', () => {
  expect(siteStats).toEqual({
    projects: allProjects.length,
    notes: jsTopics.length,
    caseStudies: caseStudies.length,
    questions: qas.length,
  });
});

test('interview answers have no leftover LaTeX and balanced code fences', () => {
  for (const qa of qas) {
    expect(qa.answer, qa.id).not.toMatch(/\\?mathcal|\\(le|ge|log)\b/);
    expect((qa.answer.match(/```/g) ?? []).length % 2, qa.id).toBe(0);
  }
});

test('no placeholder text in the published pages', () => {
  const dir = resolve(process.cwd(), 'src');
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('test'));
  const bad = files.filter((f) => /\[(Company|Your|Month|City|Degree|University)|your\.email|href="#"/.test(readFileSync(resolve(dir, f), 'utf8')));
  expect(bad).toEqual([]);
});
