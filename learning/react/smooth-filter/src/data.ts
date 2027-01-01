export interface Item {
  id: number
  name: string
  description: string
}

const WORDS = [
  'amber', 'basalt', 'cobalt', 'delta', 'ember', 'fjord', 'garnet', 'harbor', 'indigo', 'jasper', 'kestrel', 'lumen',
  'meadow', 'nickel', 'onyx', 'prism', 'quartz', 'raven', 'saffron', 'timber', 'umber', 'velvet', 'willow', 'zephyr',
]

/** Deterministic mulberry32 so the demo and the tests see the same data. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeItems(count: number, seed = 1): Item[] {
  if (!Number.isInteger(count) || count < 0) throw new RangeError('count must be a non-negative integer')
  const r = rng(seed)
  const pick = () => WORDS[Math.floor(r() * WORDS.length)]
  return Array.from({ length: count }, (_, id) => ({
    id,
    name: `${pick()} ${pick()} ${id}`,
    description: `${pick()} ${pick()} ${pick()} ${pick()}`,
  }))
}

/** Case-insensitive substring match on name or description. An empty/blank query matches everything. */
export function filterItems(items: readonly Item[], query: string): Item[] {
  const q = query.trim().toLowerCase()
  if (!q) return items.slice()
  return items.filter((it) => it.name.toLowerCase().includes(q) || it.description.toLowerCase().includes(q))
}

/** Deliberately pointless CPU work so each row has a measurable cost. Returns a value so it cannot be optimised away. */
export function burn(iterations: number): number {
  let x = 0
  for (let i = 0; i < iterations; i++) x = (x + Math.sqrt(i) * 31) % 9973
  return x
}
