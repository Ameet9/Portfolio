import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useWizard, type StorageLike } from './useWizard'

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Record<string, string> } {
  const store = { ...initial }
  return {
    store,
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => void (store[k] = v),
    removeItem: (k) => void delete store[k],
  }
}

const fillStep1 = (w: ReturnType<typeof useWizard>) => {
  w.data.name = 'Ameet'
  w.data.email = 'a@b.co'
  w.data.age = 30
}

let storage: ReturnType<typeof memoryStorage>
beforeEach(() => { storage = memoryStorage() })

describe('validation gating', () => {
  it('blocks Next on invalid step 1 and reports field errors', () => {
    const w = useWizard(storage)
    expect(w.next()).toBe(false)
    expect(w.currentStep.value).toBe(0)
    expect(Object.keys(w.errors).sort()).toEqual(['age', 'email', 'name'])
  })

  it('advances when valid, and Back always works', () => {
    const w = useWizard(storage)
    fillStep1(w)
    expect(w.next()).toBe(true)
    expect(w.currentStep.value).toBe(1)
    expect(w.back()).toBe(true)
    expect(w.currentStep.value).toBe(0)
  })

  it('cannot skip ahead past an invalid step', () => {
    const w = useWizard(storage)
    expect(w.goTo(2)).toBe(false)
    expect(w.currentStep.value).toBe(0)
  })

  it('rejects out-of-range ages and malformed email', () => {
    const w = useWizard(storage)
    w.data.name = 'Al'; w.data.email = 'nope'; w.data.age = 17
    expect(w.validateStep(0)).toBe(false)
    expect(w.errors.age).toBeDefined()
    expect(w.errors.email).toBeDefined()
  })
})

describe('persistence', () => {
  it('saves nested field edits (deep watch) and the current step', () => {
    const w = useWizard(storage)
    fillStep1(w)
    w.next()
    const saved = JSON.parse(storage.store[STORAGE_KEY])
    expect(saved.data.name).toBe('Ameet')
    expect(saved.step).toBe(1)
  })

  it('resumes data and step after a "refresh"', () => {
    const first = useWizard(storage)
    fillStep1(first)
    first.next()
    const second = useWizard(storage)
    expect(second.data.name).toBe('Ameet')
    expect(second.currentStep.value).toBe(1)
  })

  it('ignores a corrupt draft', () => {
    const w = useWizard(memoryStorage({ [STORAGE_KEY]: '{not json' }))
    expect(w.currentStep.value).toBe(0)
    expect(w.data.name).toBe('')
  })

  it('does not let a tampered draft jump to the last step with invalid data', () => {
    const tampered = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ step: 2, data: { name: '' } }) })
    const w = useWizard(tampered)
    expect(w.currentStep.value).toBe(0)
  })
})

describe('submit', () => {
  it('rejects incomplete data and sends the user to the failing step', () => {
    const w = useWizard(storage)
    fillStep1(w)
    expect(w.submit()).toBe(false)
    expect(w.currentStep.value).toBe(1)   // plan not chosen
  })

  it('clears the draft on success and does not re-save it', () => {
    const w = useWizard(storage)
    fillStep1(w)
    w.data.plan = 'pro'
    expect(w.submit()).toBe(true)
    expect(storage.store[STORAGE_KEY]).toBeUndefined()
    w.data.name = 'Changed'
    expect(storage.store[STORAGE_KEY]).toBeUndefined()
  })
})
