import { ApplicationRef } from '@angular/core'
import { getMeter, rates, type Meter } from './meter'

/** Count every ApplicationRef.tick() and print live rates into #meter (outside Angular). */
export function instrument(app: ApplicationRef, mode: string) {
  const meter = getMeter()
  meter.mode = mode
  // Angular 18.2: the public tick() calls the private _tick(), and the zoneless scheduler calls _tick() directly.
  // Counting _tick therefore sees every change-detection cycle in all three modes. This relies on a private
  // API and is for measurement only; it falls back to the public tick() if _tick does not exist.
  const a = app as unknown as { _tick?: () => void; tick: () => void }
  const key = typeof a._tick === 'function' ? '_tick' : 'tick'
  const original = (a[key] as () => void).bind(app)
  a[key] = () => { meter.ticks++; original() }

  const el = document.getElementById('meter')
  let prev: Meter = { ...meter }
  setInterval(() => {
    const r = rates(prev, meter, 1)
    prev = { ...meter }
    if (el) el.textContent =
      `mode: ${mode}\nchange-detection ticks/s : ${r.ticksPerSec.toFixed(1)}\nwidget view checks/s    : ${r.widgetChecksPerSec.toFixed(1)}\nreal data updates/s     : ${r.updatesPerSec.toFixed(1)}\ntotals: ticks=${meter.ticks} checks=${meter.widgetChecks} updates=${meter.updates}`
  }, 1000)
}
