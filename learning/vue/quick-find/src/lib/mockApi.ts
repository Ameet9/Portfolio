export interface Item { id: number; name: string }

const WORDS = ['laptop', 'lamp', 'lap desk', 'lapel pin', 'keyboard', 'monitor', 'mouse', 'webcam', 'headset', 'charger',
  'cable', 'dock', 'stand', 'speaker', 'router', 'tablet', 'phone', 'watch', 'camera', 'printer']
export const CATALOG: Item[] = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: `${WORDS[i % WORDS.length]} ${Math.floor(i / WORDS.length) + 1}` }))

export interface MockOptions {
  /** Milliseconds to wait for a given query; lets a demo make short queries SLOWER than long ones. */
  latency?: (query: string) => number
  onRequest?: (query: string) => void
}

/** A fake search endpoint honouring AbortSignal, like fetch does. */
export function makeSearch({ latency = () => 120, onRequest }: MockOptions = {}) {
  return (query: string, signal?: AbortSignal): Promise<Item[]> =>
    new Promise((resolve, reject) => {
      onRequest?.(query)
      if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
      const timer = setTimeout(() => {
        const q = query.trim().toLowerCase()
        resolve(CATALOG.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 12))
      }, latency(query))
      signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) })
    })
}
