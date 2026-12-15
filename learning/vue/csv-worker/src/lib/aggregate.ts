/** Pure CSV aggregation (date,category,amount). No DOM, so it runs on the main thread, in a worker, or in tests. */
export interface Aggregate {
  rows: number
  skipped: number                       // malformed rows (wrong shape, bad amount) - counted, never thrown on
  byCategoryCents: Record<string, number>
  byMonthCents: Record<string, number>  // "YYYY-MM"
}

export type Progress = (pct: number) => void

const DATE_RE = /^(\d{4})-(\d{2})-\d{2}$/
const PROGRESS_EVERY = 20_000

/** Money is summed as integer cents so 200k float additions don't drift. */
export function toCents(raw: string): number | null {
  const n = Number(raw)
  return raw.trim() !== '' && Number.isFinite(n) ? Math.round(n * 100) : null
}

export function aggregateCsv(text: string, onProgress?: Progress): Aggregate {
  const out: Aggregate = { rows: 0, skipped: 0, byCategoryCents: Object.create(null), byMonthCents: Object.create(null) }
  const lines = text.split(/\r?\n/)
  if (lines.length && lines[0].toLowerCase().replace(/\s/g, '') !== 'date,category,amount') {
    throw new Error('Expected header "date,category,amount"')
  }
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (line === '') continue
    const parts = line.split(',')
    const m = parts.length === 3 ? DATE_RE.exec(parts[0]) : null
    const cents = parts.length === 3 ? toCents(parts[2]) : null
    const category = parts[1]?.trim()
    if (!m || cents === null || !category) { out.skipped++; continue }
    out.rows++
    out.byCategoryCents[category] = (out.byCategoryCents[category] ?? 0) + cents
    const month = `${m[1]}-${m[2]}`
    out.byMonthCents[month] = (out.byMonthCents[month] ?? 0) + cents
    if (onProgress && i % PROGRESS_EVERY === 0) onProgress(Math.round((i / lines.length) * 100))
  }
  onProgress?.(100)
  return out
}

/** Deterministic synthetic data so runs are comparable. */
export function generateCsv(rows: number, seed = 1): string {
  let s = seed >>> 0
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  const cats = ['books', 'games', 'garden', 'grocery', 'music', 'sports', 'tools', 'travel']
  const out = new Array<string>(rows + 1)
  out[0] = 'date,category,amount'
  for (let i = 1; i <= rows; i++) {
    const month = 1 + Math.floor(rnd() * 12), day = 1 + Math.floor(rnd() * 28)
    out[i] = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')},${cats[Math.floor(rnd() * cats.length)]},${(rnd() * 500).toFixed(2)}`
  }
  return out.join('\n')
}
