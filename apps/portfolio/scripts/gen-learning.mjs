// Builds src/data/learningProjects.json from learning/<area>/<project>/README.md, and the
// counts on the Home and About pages (src/data/siteStats.json).
// Run manually after adding projects:  npm run gen:learning
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'learning');
const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const out = join(dataDir, 'learningProjects.json');
const SKIP_AREAS = new Set(['javascript']); // hand-written notes, rendered separately

const strip = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

function summarize(readme, fallback) {
  const lines = readme.replace(/\r/g, '').split('\n');
  const h = lines.findIndex((l) => /^#\s+/.test(l));
  const title = h >= 0 ? strip(lines[h].replace(/^#\s+/, '')) : fallback;
  let desc = '';
  let inCode = false;
  for (const l of lines.slice(h + 1)) {
    if (l.trim().startsWith('```')) { inCode = !inCode; continue; }
    if (inCode || !l.trim() || /^(#|\||>|[-*]\s|\d+\.\s|!\[)/.test(l.trim())) { if (desc) break; continue; }
    desc += (desc ? ' ' : '') + l.trim();
  }
  desc = strip(desc);
  if (desc.length > 260) desc = desc.slice(0, 257).replace(/\s+\S*$/, '') + '…';
  return { title, desc };
}

// Only list what is committed or staged: a folder that exists on one machine is a dead link on the site.
const tracked = new Set(
  execFileSync('git', ['ls-files', '.'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .map((f) => f.split('/').slice(0, 2).join('/')),
);

const data = {};
for (const area of readdirSync(root).sort()) {
  const dir = join(root, area);
  if (SKIP_AREAS.has(area) || !statSync(dir).isDirectory()) continue;
  const items = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (!tracked.has(`${area}/${name}`)) {
      console.warn(`Skipped ${area}/${name}: not in git yet (git add it first)`);
      continue;
    }
    const readme = join(p, 'README.md');
    const { title, desc } = existsSync(readme) ? summarize(readFileSync(readme, 'utf8'), name) : { title: name, desc: '' };
    items.push({ id: name, title, desc, hasReadme: existsSync(readme) });
  }
  if (items.length) data[area] = items;
}
writeFileSync(out, JSON.stringify(data, null, 1) + '\n');

const countIds = (file) => (readFileSync(join(dataDir, file), 'utf8').match(/^ {4}id: '/gm) ?? []).length;
const stats = {
  projects: Object.values(data).flat().length,
  notes: readdirSync(join(root, 'javascript')).filter((f) => /^\d+-.*\.md$/.test(f)).length,
  caseStudies: countIds('caseStudies.ts'),
  questions: countIds('interviewQuestions.ts'),
};
writeFileSync(join(dataDir, 'siteStats.json'), JSON.stringify(stats, null, 1) + '\n');
console.log(Object.entries(data).map(([a, i]) => `${a}: ${i.length}`).join(', '));
