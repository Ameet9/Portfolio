import { computed, reactive, ref, watch, type InjectionKey } from 'vue'
import { defaultData, Errors, STEP_COUNT, stepValidators, type WizardData } from './validation'

export const STORAGE_KEY = 'onboarding-wizard-draft-v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface Draft {
  step: number
  data: WizardData
}

/** Hydrate defensively: storage is user-controlled, so never trust its shape. */
function loadDraft(storage: StorageLike | undefined): Draft {
  const fresh: Draft = { step: 0, data: defaultData() }
  if (!storage) return fresh
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return fresh
    const parsed = JSON.parse(raw) as Partial<Draft>
    const step = Number.isInteger(parsed.step) ? Math.min(Math.max(parsed.step as number, 0), STEP_COUNT - 1) : 0
    return { step, data: { ...defaultData(), ...(parsed.data ?? {}) } }
  } catch {
    return fresh
  }
}

export function useWizard(storage: StorageLike | undefined = globalThis.localStorage) {
  const draft = loadDraft(storage)
  const data = reactive<WizardData>(draft.data)
  const errors = reactive<Errors>({})
  const currentStep = ref(0)
  const submitted = ref(false)

  const clearErrors = () => Object.keys(errors).forEach((k) => delete errors[k as keyof Errors])

  function validateStep(step: number): boolean {
    const found = stepValidators[step](data)
    clearErrors()
    Object.assign(errors, found)
    return Object.keys(found).length === 0
  }

  const allPriorValid = (step: number) => stepValidators.slice(0, step).every((v) => Object.keys(v(data)).length === 0)

  /** Jump only if every earlier step is valid, so step 3 cannot be reached by skipping. */
  function goTo(step: number): boolean {
    if (step < 0 || step >= STEP_COUNT) return false
    if (step > currentStep.value && !allPriorValid(step)) return false
    clearErrors()
    currentStep.value = step
    return true
  }

  function next(): boolean {
    if (!validateStep(currentStep.value)) return false
    return goTo(currentStep.value + 1)
  }

  const back = () => goTo(currentStep.value - 1)

  function submit(): boolean {
    for (let s = 0; s < STEP_COUNT; s++) {
      if (!validateStep(s)) {
        currentStep.value = s
        return false
      }
    }
    storage?.removeItem(STORAGE_KEY)   // draft is used up
    submitted.value = true
    return true
  }

  // Restore the step through goTo so a tampered draft cannot skip validation.
  for (let s = 1; s <= draft.step; s++) if (!goTo(s)) break

  const persist = () => {
    if (submitted.value || !storage) return
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ step: currentStep.value, data }))
    } catch { /* quota / private mode: persistence is best-effort */ }
  }
  // deep: data is a nested object, so shallow watching would miss field edits.
  watch([data, currentStep], persist, { deep: true, flush: 'sync' })

  return {
    data,
    errors,
    currentStep,
    submitted,
    isLastStep: computed(() => currentStep.value === STEP_COUNT - 1),
    validateStep,
    goTo,
    next,
    back,
    submit,
  }
}

export type Wizard = ReturnType<typeof useWizard>
export const WIZARD_KEY: InjectionKey<Wizard> = Symbol('wizard')
