import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core'
import { EMPTY, STEPS, StepNo, WizardData, sanitize, stepErrors } from './wizard.model'

export const WIZARD_KEY = 'formflow-draft'
export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const WIZARD_STORAGE = new InjectionToken<KeyValueStore | null>('WIZARD_STORAGE', {
  providedIn: 'root',
  factory: () => { try { return window.localStorage } catch { return null } },
})
/** The mocked backend. Replace with a real HttpClient call; must reject on failure. */
export const SUBMIT_API = new InjectionToken<(d: WizardData) => Promise<void>>('SUBMIT_API', {
  providedIn: 'root',
  factory: () => (_d: WizardData) => new Promise<void>((resolve) => setTimeout(resolve, 400)),
})

@Injectable({ providedIn: 'root' })
export class WizardStateService {
  private readonly store = inject(WIZARD_STORAGE)
  private readonly api = inject(SUBMIT_API)
  private readonly _data = signal<WizardData>(this.load())

  readonly formData = this._data.asReadonly()
  readonly submitting = signal(false)
  readonly submitted = signal(false)
  readonly step1Done = computed(() => stepErrors(1, this._data()).length === 0)
  readonly step2Done = computed(() => stepErrors(2, this._data()).length === 0)

  /** A step is complete when it AND every earlier step validate. */
  isStepComplete(step: StepNo): boolean {
    return STEPS.filter((s) => s <= step).every((s) => stepErrors(s, this._data()).length === 0)
  }

  /** First step the user is allowed to be on (1, 2 or 3). */
  firstIncompleteStep(): StepNo {
    for (const s of [1, 2] as const) if (stepErrors(s, this._data()).length > 0) return s
    return 3
  }

  updateStep(partial: Partial<WizardData>): void {
    this._data.update((d) => sanitize({ ...d, ...partial }))
    this.persist()
  }

  async submit(): Promise<boolean> {
    if (this.submitting() || this.firstIncompleteStep() !== 3) return false      // re-validate here too: the guard is not the only defence
    this.submitting.set(true)
    try {
      await this.api(this._data())
      this.clear()                                       // clear on SUCCESS only: a failed submit keeps the draft
      this.submitted.set(true)
      return true
    } catch {
      return false
    } finally {
      this.submitting.set(false)
    }
  }

  clear(): void {
    this._data.set({ ...EMPTY })
    try { this.store?.removeItem(WIZARD_KEY) } catch { /* ignore */ }
  }

  /** Another tab changed the draft: adopt it (last write wins). Call from a `storage` event listener. */
  adoptFromStorageEvent(e: { key: string | null; newValue: string | null }): void {
    if (e.key !== WIZARD_KEY) return
    this._data.set(e.newValue === null ? { ...EMPTY } : this.parse(e.newValue))
  }

  private persist(): void {
    try { this.store?.setItem(WIZARD_KEY, JSON.stringify(this._data())) } catch { /* quota/private mode: keep working in memory */ }
  }

  private load(): WizardData {
    try {
      const raw = this.store?.getItem(WIZARD_KEY)
      return raw ? this.parse(raw) : { ...EMPTY }
    } catch { return { ...EMPTY } }
  }

  private parse(raw: string): WizardData {
    try { return sanitize(JSON.parse(raw)) } catch { return { ...EMPTY } }
  }
}
