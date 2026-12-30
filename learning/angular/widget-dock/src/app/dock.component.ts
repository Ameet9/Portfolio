import { ChangeDetectionStrategy, Component, ComponentRef, OnDestroy, ViewChild, ViewContainerRef, signal } from '@angular/core'
import { REGISTRY, has, sanitizeInputs } from './registry'

export interface WidgetState { id: number; type: string; inputs: Record<string, string | number> }
export const STORAGE_KEY = 'widget-dock.layout.v1'
export const MAX_WIDGETS = 24

interface Live { id: number; type: string; ref: ComponentRef<any>; sub: { unsubscribe(): void } }

@Component({
  selector: 'wd-dock', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="dock" aria-live="polite"><ng-container #slot /> @if (count() === 0) { <em>empty — add a widget</em> }</div>`,
})
export class DockComponent implements OnDestroy {
  @ViewChild('slot', { read: ViewContainerRef, static: true }) private host!: ViewContainerRef
  private live: Live[] = []
  private nextId = 1
  readonly count = signal(0)
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage

  add(type: string, rawInputs: unknown = {}): number {
    if (!has(REGISTRY, type)) throw new Error(`unknown widget type: ${String(type).slice(0, 30)}`)
    if (this.live.length >= MAX_WIDGETS) throw new Error('dock is full')
    const inputs = sanitizeInputs(type, rawInputs)
    const ref = this.host.createComponent(REGISTRY[type].component)
    for (const [k, v] of Object.entries(inputs)) ref.setInput(k, v)        // marks OnPush components dirty
    const id = this.nextId++
    const sub = ref.instance.closeRequested.subscribe(() => this.remove(id))
    this.live.push({ id, type, ref, sub })
    ref.changeDetectorRef.detectChanges()
    this.count.set(this.live.length)
    this.save()
    return id
  }

  remove(id: number): boolean {
    const i = this.live.findIndex((w) => w.id === id)
    if (i < 0) return false
    const [w] = this.live.splice(i, 1)
    w.sub.unsubscribe()
    w.ref.destroy()                                                          // runs ngOnDestroy and removes the DOM node
    this.count.set(this.live.length)
    this.save()
    return true
  }

  update(id: number, name: string, value: string | number): void {
    const w = this.live.find((x) => x.id === id)
    if (!w) throw new Error('no such widget')
    const clean = sanitizeInputs(w.type, { [name]: value })
    if (!has(clean, name)) throw new Error(`input not allowed: ${name}`)
    w.ref.setInput(name, clean[name])
    this.save()
  }

  move(id: number, toIndex: number): void {
    const i = this.live.findIndex((w) => w.id === id)
    if (i < 0 || toIndex < 0 || toIndex >= this.live.length) throw new Error('bad move')
    const [w] = this.live.splice(i, 1)
    this.live.splice(toIndex, 0, w)
    this.host.move(w.ref.hostView, toIndex)
    this.save()
  }

  snapshot(): WidgetState[] {
    return this.live.map((w) => ({ id: w.id, type: w.type, inputs: this.readInputs(w) }))
  }

  private readInputs(w: Live): Record<string, string | number> {
    const out: Record<string, string | number> = {}
    for (const name of Object.keys(REGISTRY[w.type].inputs)) out[name] = w.ref.instance[name]
    return out
  }

  private save(): void {
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.snapshot().map(({ type, inputs }) => ({ type, inputs })))) }
    catch { /* quota/private mode: layout persistence is best effort */ }
  }

  /** Rebuild from storage. Anything malformed or unknown is skipped, never thrown. Returns how many widgets were restored. */
  restore(): number {
    let restored = 0
    try {
      const parsed: unknown = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? 'null')
      if (!Array.isArray(parsed)) return 0
      for (const item of parsed.slice(0, MAX_WIDGETS)) {
        if (typeof item !== 'object' || item === null || typeof (item as any).type !== 'string' || !has(REGISTRY, (item as any).type)) continue
        try { this.add((item as any).type, (item as any).inputs); restored++ } catch { /* skip bad entry */ }
      }
    } catch { return restored }
    return restored
  }

  ngOnDestroy(): void {
    for (const w of this.live) w.sub.unsubscribe()
    this.live = []                                                          // child components are destroyed with the host view
  }
}
