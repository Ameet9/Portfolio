/** Deterministic fake data so tests and demo agree. */
function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function makeSeries(points: number, seed = 1): number[] {
  if (!Number.isInteger(points) || points < 0) throw new RangeError('points must be a non-negative integer')
  const r = lcg(seed)
  let v = 100
  return Array.from({ length: points }, () => (v += (r() - 0.5) * 4))
}

export interface Row {
  id: number
  name: string
  amount: number
}

export function makeRows(count: number, seed = 2): Row[] {
  if (!Number.isInteger(count) || count < 0) throw new RangeError('count must be a non-negative integer')
  const r = lcg(seed)
  return Array.from({ length: count }, (_, id) => ({ id, name: `Account ${id}`, amount: Math.round(r() * 100000) / 100 }))
}

/** SVG polyline "points" string for a series scaled into a width x height box. */
export function toPolyline(series: readonly number[], width: number, height: number): string {
  if (series.length === 0) return ''
  const min = Math.min(...series)
  const max = Math.max(...series)
  const span = max - min || 1
  const step = series.length > 1 ? width / (series.length - 1) : 0
  return series.map((v, i) => `${(i * step).toFixed(1)},${(height - ((v - min) / span) * height).toFixed(1)}`).join(' ')
}
