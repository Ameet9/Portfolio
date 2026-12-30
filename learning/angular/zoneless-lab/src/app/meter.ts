/** Global counters read by the page and by the browser check. Plain object: no signals, no zone. */
export interface Meter { ticks: number; widgetChecks: number; updates: number; mode: string }

export function getMeter(): Meter {
  const w = globalThis as unknown as { __cd?: Meter }
  return (w.__cd ??= { ticks: 0, widgetChecks: 0, updates: 0, mode: 'unknown' })
}

/** Per-second rates between two snapshots. */
export function rates(a: Meter, b: Meter, seconds: number) {
  if (!(seconds > 0)) throw new Error('seconds must be > 0')
  return {
    ticksPerSec: (b.ticks - a.ticks) / seconds,
    widgetChecksPerSec: (b.widgetChecks - a.widgetChecks) / seconds,
    updatesPerSec: (b.updates - a.updates) / seconds,
  }
}

/** Interval for widget i: spread between 200 and 999 ms so updates do not align. */
export function widgetInterval(i: number): number {
  return 200 + ((i * 37) % 800)
}
