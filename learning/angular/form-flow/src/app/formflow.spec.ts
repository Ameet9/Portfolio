import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { routes } from './routes'
import { SUBMIT_API, WIZARD_KEY, WIZARD_STORAGE, WizardStateService } from './wizard-state.service'
import { EMPTY, WizardData, experienceErrors, personalErrors, sanitize, stepErrors } from './wizard.model'

const GOOD: WizardData = { fullName: 'Ada Lovelace', email: 'ada@example.com', yearsExperience: 7, currentRole: 'Engineer', summary: 'Hi' }

function fakeStorage(initial?: string) {
  const m = new Map<string, string>(initial === undefined ? [] : [[WIZARD_KEY, initial]])
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

function setup(opts: { stored?: string; storage?: unknown; api?: (d: WizardData) => Promise<void> } = {}) {
  const store = fakeStorage(opts.stored)
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      { provide: WIZARD_STORAGE, useValue: opts.storage === undefined ? store : opts.storage },
      { provide: SUBMIT_API, useValue: opts.api ?? (async () => {}) },
    ],
  })
  return { store, wiz: TestBed.inject(WizardStateService), router: TestBed.inject(Router) }
}

describe('model: validation', () => {
  it('personal', () => {
    expect(personalErrors(GOOD)).toEqual([])
    expect(personalErrors({ ...GOOD, fullName: ' a ' }).length).toBe(1)
    expect(personalErrors({ ...GOOD, email: 'nope' }).length).toBe(1)
    expect(personalErrors({ ...GOOD, email: 'a@b' }).length).toBe(1)
    expect(personalErrors({ ...GOOD, fullName: 'x'.repeat(101) }).length).toBe(1)
    expect(personalErrors(EMPTY).length).toBe(2)
  })
  it('experience', () => {
    expect(experienceErrors(GOOD)).toEqual([])
    for (const bad of [null, -1, 61, 1.5, NaN]) expect(experienceErrors({ ...GOOD, yearsExperience: bad as number | null }).length).toBe(1)
    expect(experienceErrors({ ...GOOD, currentRole: ' ' }).length).toBe(1)
    expect(experienceErrors({ ...GOOD, summary: 'x'.repeat(1001) }).length).toBe(1)
    expect(experienceErrors({ ...GOOD, yearsExperience: 0 })).toEqual([])
  })
  it('step 3 has no field rules of its own', () => expect(stepErrors(3, EMPTY)).toEqual([]))
  it('sanitize drops wrong types and caps lengths (untrusted storage)', () => {
    expect(sanitize(null)).toEqual(EMPTY)
    expect(sanitize('str')).toEqual(EMPTY)
    expect(sanitize({ fullName: 5, email: {}, yearsExperience: '7', currentRole: [], summary: null })).toEqual(EMPTY)
    expect(sanitize({ yearsExperience: Infinity }).yearsExperience).toBeNull()
    expect(sanitize({ fullName: 'x'.repeat(500) }).fullName.length).toBe(200)
    expect(sanitize({ ...GOOD, __proto__: { evil: 1 }, extra: 1 })).toEqual(GOOD)
  })
})

describe('WizardStateService', () => {
  it('starts empty and merges partial updates', () => {
    const { wiz } = setup()
    expect(wiz.formData()).toEqual(EMPTY)
    wiz.updateStep({ fullName: 'Ada Lovelace' })
    wiz.updateStep({ email: 'ada@example.com' })
    expect(wiz.formData().fullName).toBe('Ada Lovelace')
    expect(wiz.formData().email).toBe('ada@example.com')
  })

  it('updates are sanitised too (oversized or mistyped values never reach state or storage)', () => {
    const { wiz, store } = setup()
    wiz.updateStep({ summary: 'x'.repeat(5000), yearsExperience: '7' as unknown as number })
    expect(wiz.formData().summary.length).toBe(2000)
    expect(wiz.formData().yearsExperience).toBeNull()
    expect(JSON.parse(store.m.get(WIZARD_KEY)!).summary.length).toBe(2000)
  })

  it('persists on every update and rehydrates in the constructor', () => {
    const { store, wiz } = setup()
    wiz.updateStep(GOOD)
    expect(JSON.parse(store.m.get(WIZARD_KEY)!)).toEqual(GOOD)
    TestBed.resetTestingModule()
    const again = setup({ stored: store.m.get(WIZARD_KEY) })
    expect(again.wiz.formData()).toEqual(GOOD)
    expect(again.wiz.firstIncompleteStep()).toBe(3)
  })

  it('survives corrupt, hostile or throwing storage', () => {
    for (const bad of ['not json', '[]', '{"fullName": 5}', 'null', '"x"']) {
      TestBed.resetTestingModule()
      expect(setup({ stored: bad }).wiz.formData()).toEqual(EMPTY)
    }
    TestBed.resetTestingModule()
    const angry = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('x') } }
    const { wiz } = setup({ storage: angry })
    expect(() => wiz.updateStep({ fullName: 'Ada' })).not.toThrow()
    expect(wiz.formData().fullName).toBe('Ada')
    expect(() => wiz.clear()).not.toThrow()
    TestBed.resetTestingModule()
    expect(() => setup({ storage: null }).wiz.updateStep({ fullName: 'x1' })).not.toThrow()
  })

  it('isStepComplete requires every earlier step too', () => {
    const { wiz } = setup()
    expect([wiz.isStepComplete(1), wiz.isStepComplete(2), wiz.isStepComplete(3)]).toEqual([false, false, false])
    wiz.updateStep({ yearsExperience: 3, currentRole: 'Dev' })       // step 2 data valid, step 1 not
    expect(wiz.isStepComplete(2)).toBe(false)
    wiz.updateStep({ fullName: 'Ada Lovelace', email: 'ada@example.com' })
    expect([wiz.isStepComplete(1), wiz.isStepComplete(2), wiz.isStepComplete(3)]).toEqual([true, true, true])
    expect(wiz.firstIncompleteStep()).toBe(3)
  })

  it('submit success clears signal state AND storage', async () => {
    const calls: WizardData[] = []
    const { wiz, store } = setup({ api: async (d) => { calls.push(d) } })
    wiz.updateStep(GOOD)
    expect(await wiz.submit()).toBe(true)
    expect(calls).toEqual([GOOD])
    expect(wiz.formData()).toEqual(EMPTY)
    expect(store.m.has(WIZARD_KEY)).toBe(false)
    expect(wiz.submitted()).toBe(true)
  })

  it('submit failure keeps the draft', async () => {
    const { wiz, store } = setup({ api: async () => { throw new Error('500') } })
    wiz.updateStep(GOOD)
    expect(await wiz.submit()).toBe(false)
    expect(wiz.formData()).toEqual(GOOD)
    expect(store.m.has(WIZARD_KEY)).toBe(true)
    expect(wiz.submitting()).toBe(false)
  })

  it('submit refuses an incomplete draft without calling the API (guard is not the only defence)', async () => {
    let called = 0
    const { wiz } = setup({ api: async () => { called++ } })
    wiz.updateStep({ fullName: 'Ada Lovelace' })
    expect(await wiz.submit()).toBe(false)
    expect(called).toBe(0)
  })

  it('double submit while in flight calls the API once', async () => {
    let called = 0
    let release!: () => void
    const { wiz } = setup({ api: () => new Promise<void>((r) => { called++; release = r }) })
    wiz.updateStep(GOOD)
    const first = wiz.submit()
    expect(await wiz.submit()).toBe(false)
    release()
    expect(await first).toBe(true)
    expect(called).toBe(1)
  })

  it('adopts changes from another tab (storage event), ignores other keys, handles removal', () => {
    const { wiz } = setup()
    wiz.adoptFromStorageEvent({ key: WIZARD_KEY, newValue: JSON.stringify(GOOD) })
    expect(wiz.formData()).toEqual(GOOD)
    wiz.adoptFromStorageEvent({ key: 'other', newValue: JSON.stringify(EMPTY) })
    expect(wiz.formData()).toEqual(GOOD)
    wiz.adoptFromStorageEvent({ key: WIZARD_KEY, newValue: 'garbage{' })
    expect(wiz.formData()).toEqual(EMPTY)
    wiz.updateStep(GOOD)
    wiz.adoptFromStorageEvent({ key: WIZARD_KEY, newValue: null })
    expect(wiz.formData()).toEqual(EMPTY)
  })
})

describe('route guards (URL typed directly)', () => {
  it('step 2 and 3 redirect to step 1 on an empty draft', async () => {
    const { router } = setup()
    const h = await RouterTestingHarness.create()
    await h.navigateByUrl('/step/2')
    expect(router.url).toBe('/step/1')
    await h.navigateByUrl('/step/3')
    expect(router.url).toBe('/step/1')
  })

  it('step 3 redirects to step 2 when only step 1 is valid', async () => {
    const { wiz, router } = setup()
    wiz.updateStep({ fullName: 'Ada Lovelace', email: 'ada@example.com' })
    const h = await RouterTestingHarness.create()
    await h.navigateByUrl('/step/3')
    expect(router.url).toBe('/step/2')
    await h.navigateByUrl('/step/2')
    expect(router.url).toBe('/step/2')
  })

  it('a complete draft opens all steps; going BACK to an earlier step is always allowed', async () => {
    const { wiz, router } = setup()
    wiz.updateStep(GOOD)
    const h = await RouterTestingHarness.create()
    await h.navigateByUrl('/step/3')
    expect(router.url).toBe('/step/3')
    await h.navigateByUrl('/step/1')
    expect(router.url).toBe('/step/1')
  })

  it('invalidating step 1 later blocks the NEXT navigation (guards run on navigation only, not continuously)', async () => {
    const { wiz, router } = setup()
    wiz.updateStep(GOOD)
    const h = await RouterTestingHarness.create()
    await h.navigateByUrl('/step/3')
    wiz.updateStep({ email: 'broken' })
    expect(router.url).toBe('/step/3')                     // already inside: Angular does not re-run guards by itself
    await h.navigateByUrl('/step/2')
    expect(router.url).toBe('/step/1')
  })

  it('root and unknown URLs land on step 1', async () => {
    const { router } = setup()
    const h = await RouterTestingHarness.create()
    await h.navigateByUrl('/')
    expect(router.url).toBe('/step/1')
    await h.navigateByUrl('/step/99')
    expect(router.url).toBe('/step/1')
  })
})

describe('components, end to end through the real forms', () => {
  function type(el: HTMLInputElement | HTMLTextAreaElement, v: string) { el.value = v; el.dispatchEvent(new Event('input')) }

  it('typing pushes drafts to shared state/storage on every edit; Next is blocked until valid', async () => {
    const { wiz, router, store } = setup()
    const h = await RouterTestingHarness.create('/step/1')
    const root = h.routeNativeElement as HTMLElement
    type(root.querySelector('[formcontrolname=fullName]') as HTMLInputElement, 'Ada Lovelace')
    expect(wiz.formData().fullName).toBe('Ada Lovelace')
    expect(JSON.parse(store.m.get(WIZARD_KEY)!).fullName).toBe('Ada Lovelace')          // partial draft saved even though invalid
    ;(root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    await h.fixture.whenStable(); h.detectChanges()
    expect(router.url).toBe('/step/1')
    expect(root.querySelector('[role=alert]')!.textContent).toContain('valid email')
    type(root.querySelector('[formcontrolname=email]') as HTMLInputElement, 'ada@example.com')
    ;(root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    await h.fixture.whenStable()
    expect(router.url).toBe('/step/2')
  })

  it('form patches its initial values from the shared state (refresh/rehydrate)', async () => {
    const { store } = setup({ stored: JSON.stringify(GOOD) })
    expect(store.m.size).toBe(1)
    const h = await RouterTestingHarness.create('/step/1')
    const root = h.routeNativeElement as HTMLElement
    expect((root.querySelector('[formcontrolname=fullName]') as HTMLInputElement).value).toBe('Ada Lovelace')
    expect((root.querySelector('[formcontrolname=email]') as HTMLInputElement).value).toBe('ada@example.com')
  })

  it('review shows the data as text (no HTML injection) and submit clears the draft', async () => {
    const { wiz, store } = setup()
    wiz.updateStep({ ...GOOD, summary: '<img src=x onerror=alert(1)>' })
    const h = await RouterTestingHarness.create('/step/3')
    const root = h.routeNativeElement as HTMLElement
    expect(root.querySelector('[data-testid=name]')!.textContent).toBe('Ada Lovelace')
    expect(root.querySelector('[data-testid=summary]')!.textContent).toBe('<img src=x onerror=alert(1)>')
    expect(root.querySelector('img')).toBeNull()
    ;(Array.from(root.querySelectorAll('button')).find((b) => b.textContent!.includes('Submit')) as HTMLButtonElement).click()
    await h.fixture.whenStable(); h.detectChanges()
    expect(root.querySelector('[data-testid=done]')).not.toBeNull()
    expect(store.m.has(WIZARD_KEY)).toBe(false)
  })

  it('failed submit shows an error and keeps the draft', async () => {
    const { wiz, store } = setup({ api: async () => { throw new Error('down') } })
    wiz.updateStep(GOOD)
    const h = await RouterTestingHarness.create('/step/3')
    const root = h.routeNativeElement as HTMLElement
    ;(Array.from(root.querySelectorAll('button')).find((b) => b.textContent!.includes('Submit')) as HTMLButtonElement).click()
    await h.fixture.whenStable(); h.detectChanges()
    expect(root.querySelector('[role=alert]')!.textContent).toContain('still saved')
    expect(store.m.has(WIZARD_KEY)).toBe(true)
  })
})
