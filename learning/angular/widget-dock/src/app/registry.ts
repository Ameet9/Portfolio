import { Type } from '@angular/core'
import { ClockWidget, CounterWidget, NoteWidget } from './widgets'

export type InputKind = 'string' | 'number'
export interface WidgetDef {
  title: string
  component: Type<{ closeRequested: { subscribe: (fn: () => void) => { unsubscribe(): void } } }>
  /** The ONLY inputs a caller (or saved layout) may set, with their expected primitive type and limits. */
  inputs: Record<string, { kind: InputKind; max?: number }>
}

export const REGISTRY: Record<string, WidgetDef> = {
  clock: { title: 'Clock', component: ClockWidget, inputs: { label: { kind: 'string', max: 40 } } },
  counter: { title: 'Counter', component: CounterWidget, inputs: { value: { kind: 'number' } } },
  note: { title: 'Note', component: NoteWidget, inputs: { text: { kind: 'string', max: 200 } } },
}

export const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** Keep only allow-listed inputs of the right type and size. Never trusts the caller or localStorage. */
export function sanitizeInputs(type: string, raw: unknown): Record<string, string | number> {
  const def = has(REGISTRY, type) ? REGISTRY[type] : undefined
  if (!def) throw new Error(`unknown widget type: ${String(type).slice(0, 30)}`)
  const out: Record<string, string | number> = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [name, spec] of Object.entries(def.inputs)) {
    if (!has(raw, name)) continue
    const v = (raw as Record<string, unknown>)[name]
    if (spec.kind === 'string' && typeof v === 'string') out[name] = spec.max ? v.slice(0, spec.max) : v
    else if (spec.kind === 'number' && typeof v === 'number' && Number.isFinite(v)) out[name] = v
  }
  return out
}
