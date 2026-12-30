import { DOCUMENT } from '@angular/common'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { AppComponent } from './app.component'
import { MATCH_MEDIA, MODES, STORAGE_KEY, THEME_STORAGE, ThemeService, isMode, nextMode, resolveTheme } from './theme.service'

class FakeMql {
  matches: boolean
  listeners = new Set<() => void>()
  constructor(m: boolean) { this.matches = m }
  addEventListener(_t: string, cb: () => void) { this.listeners.add(cb) }
  removeEventListener(_t: string, cb: () => void) { this.listeners.delete(cb) }
  flip(m: boolean) { this.matches = m; this.listeners.forEach((cb) => cb()) }
}
const fakeStore = (initial?: string) => {
  const m = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]])
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

function setup(opts: { stored?: string; systemDark?: boolean; store?: unknown } = {}) {
  const mql = new FakeMql(opts.systemDark ?? false)
  const store = fakeStore(opts.stored)
  TestBed.configureTestingModule({
    providers: [
      { provide: THEME_STORAGE, useValue: opts.store === undefined ? store : opts.store },
      { provide: MATCH_MEDIA, useValue: () => mql },
    ],
  })
  const svc = TestBed.inject(ThemeService)
  const root = TestBed.inject(DOCUMENT).documentElement
  return { svc, mql, store, root }
}

describe('pure helpers', () => {
  it('resolveTheme', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
  it('isMode rejects non-modes', () => {
    for (const bad of [null, undefined, 1, 'Dark', '', 'auto', {}]) expect(isMode(bad)).toBe(false)
    for (const ok of MODES) expect(isMode(ok)).toBe(true)
  })
  it('nextMode cycles through all three and wraps', () => {
    expect(nextMode('light')).toBe('dark')
    expect(nextMode('dark')).toBe('system')
    expect(nextMode('system')).toBe('light')
  })
})

describe('ThemeService', () => {
  afterEach(() => {
    const r = document.documentElement
    r.removeAttribute('data-theme'); r.style.removeProperty('color-scheme')
  })

  it('defaults to system and applies the OS preference (no storage)', () => {
    const { svc, root } = setup({ systemDark: true })
    expect(svc.mode).toBe('system')
    expect(svc.resolved).toBe('dark')
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(root.style.colorScheme).toBe('dark')
  })

  it('restores a stored choice and it beats the OS', () => {
    const { svc, root } = setup({ stored: 'light', systemDark: true })
    expect(svc.mode).toBe('light')
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('ignores a tampered stored value', () => {
    const { svc } = setup({ stored: '<script>', systemDark: false })
    expect(svc.mode).toBe('system')
    expect(svc.resolved).toBe('light')
  })

  it('set() updates DOM, persists and emits', async () => {
    const { svc, root, store } = setup()
    svc.set('dark')
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(store.m.get(STORAGE_KEY)).toBe('dark')
    expect(await firstValueFrom(svc.mode$)).toBe('dark')
    expect(await firstValueFrom(svc.resolved$)).toBe('dark')
  })

  it('late subscribers get the latest value immediately (BehaviorSubject)', async () => {
    const { svc } = setup()
    svc.set('dark'); svc.set('light')
    expect(await firstValueFrom(svc.mode$)).toBe('light')
  })

  it('set() with an invalid mode is ignored and not persisted', () => {
    const { svc, store } = setup()
    svc.set('purple' as never)
    expect(svc.mode).toBe('system')
    expect(store.m.has(STORAGE_KEY)).toBe(false)
  })

  it('cycle() walks light -> dark -> system', () => {
    const { svc } = setup({ stored: 'light' })
    svc.cycle(); expect(svc.mode).toBe('dark')
    svc.cycle(); expect(svc.mode).toBe('system')
    svc.cycle(); expect(svc.mode).toBe('light')
  })

  it('in system mode it follows live OS changes', () => {
    const { svc, mql, root } = setup({ systemDark: false })
    expect(root.getAttribute('data-theme')).toBe('light')
    mql.flip(true)
    expect(svc.resolved).toBe('dark')
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('in an explicit mode OS changes are ignored', () => {
    const { svc, mql, root } = setup({ stored: 'light', systemDark: false })
    mql.flip(true)
    expect(svc.resolved).toBe('light')
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('resolved$ does not re-emit when the resolved theme is unchanged', () => {
    const { svc, mql } = setup({ systemDark: true })
    const seen: string[] = []
    svc.resolved$.subscribe((t) => seen.push(t))
    mql.flip(true)                     // still dark
    svc.set('dark')                    // system -> dark, still dark
    expect(seen).toEqual(['dark'])
    svc.set('light')
    expect(seen).toEqual(['dark', 'light'])
  })

  it('survives storage that throws on read and on write', () => {
    const angry = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('quota') } }
    const { svc, root } = setup({ store: angry, systemDark: true })
    expect(svc.mode).toBe('system')
    expect(() => svc.set('light')).not.toThrow()
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('works with no storage at all (null)', () => {
    const { svc } = setup({ store: null })
    expect(() => svc.set('dark')).not.toThrow()
    expect(svc.mode).toBe('dark')
  })

  it('removes the media listener on destroy', () => {
    const { mql } = setup()
    expect(mql.listeners.size).toBe(1)
    TestBed.resetTestingModule()
    expect(mql.listeners.size).toBe(0)
  })
})

describe('AppComponent', () => {
  it('shows mode and resolved theme and the button cycles it', async () => {
    const { svc } = setup({ stored: 'light' })
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('[data-testid=mode]')!.textContent).toBe('light')
    expect(el.querySelector('[data-testid=resolved]')!.textContent).toBe('light')
    el.querySelector('button')!.click()
    fixture.detectChanges()
    expect(svc.mode).toBe('dark')
    expect(el.querySelector('[data-testid=mode]')!.textContent).toBe('dark')
    expect(el.querySelector('[data-testid=resolved]')!.textContent).toBe('dark')
    expect(el.querySelector('button')!.getAttribute('aria-label')).toContain('dark')
  })
})
