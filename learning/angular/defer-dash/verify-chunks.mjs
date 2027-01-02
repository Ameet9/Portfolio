// Usage: ng build && node verify-chunks.mjs
// Proves the @defer boundaries are real: each widget's code lives only in chunks that are NOT reachable from main.js by static import.
import fs from 'node:fs'
import path from 'node:path'

const dir = path.join('dist', 'defer-dash', 'browser')
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]))

const initial = new Set(['main.js'])
const queue = ['main.js']
while (queue.length) {
  const f = queue.pop()
  for (const m of src[f].matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)) {
    if (!initial.has(m[1])) { initial.add(m[1]); queue.push(m[1]) }
  }
}

const markers = { chart: 'revenue chart', table: 'Account ', comments: 'Looks great', recs: 'Deferrable views' }
let bad = 0
for (const [name, marker] of Object.entries(markers)) {
  const where = files.filter((f) => src[f].includes(marker))
  const eager = where.filter((f) => initial.has(f))
  const ok = where.length > 0 && eager.length === 0
  if (!ok) bad++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(8)} found in ${where.join(', ') || '(nowhere)'}${eager.length ? '  <-- EAGER: ' + eager.join(', ') : ''}`)
}
const eagerKb = [...initial].reduce((n, f) => n + Buffer.byteLength(src[f]), 0) / 1024
console.log(`initial JS (main + static imports, excl. polyfills): ${eagerKb.toFixed(1)} kB in ${initial.size} files; lazy files: ${files.filter((f) => !initial.has(f) && f !== 'polyfills.js').length}`)
process.exit(bad ? 1 : 0)
