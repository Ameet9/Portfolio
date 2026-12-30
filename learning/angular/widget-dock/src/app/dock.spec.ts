import { ComponentFixture, TestBed } from '@angular/core/testing'
import { DockComponent, MAX_WIDGETS, STORAGE_KEY } from './dock.component'
import { sanitizeInputs } from './registry'
import { ClockWidget } from './widgets'

function fakeStorage(initial?: string) {
  const m = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]])
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('DockComponent', () => {
  let fixture: ComponentFixture<DockComponent>
  let dock: DockComponent
  let store: ReturnType<typeof fakeStorage>
  const el = () => fixture.nativeElement as HTMLElement
  const kinds = () => Array.from(el().querySelectorAll('wd-clock, wd-counter, wd-note')).map((e) => e.tagName.toLowerCase())

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DockComponent] })
    fixture = TestBed.createComponent(DockComponent)
    dock = fixture.componentInstance
    store = fakeStorage()
    dock.storage = store
    fixture.detectChanges()
  })
  afterEach(() => { fixture.destroy(); expect(ClockWidget.activeTimers).toBe(0) })

  it('starts empty and shows the empty hint', () => {
    expect(el().textContent).toContain('empty')
    expect(dock.count()).toBe(0)
  })

  it('creates widgets dynamically and renders the inputs set with setInput', () => {
    dock.add('counter', { value: 5 })
    dock.add('note', { text: 'hello' })
    fixture.detectChanges()
    expect(kinds()).toEqual(['wd-counter', 'wd-note'])
    expect(el().querySelector('.v')!.textContent).toBe('5')
    expect(el().querySelector('.n')!.textContent).toBe('hello')
    expect(el().textContent).not.toContain('empty')
  })

  it('updating an input on an OnPush widget re-renders it', () => {
    const id = dock.add('counter', { value: 1 })
    dock.update(id, 'value', 42)
    fixture.detectChanges()
    expect(el().querySelector('.v')!.textContent).toBe('42')
  })

  it('the widget works on its own (internal state) and its close button removes it', () => {
    dock.add('counter')
    dock.add('note', { text: 'x' })
    fixture.detectChanges()
    ;(el().querySelector('.inc') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(el().querySelector('.v')!.textContent).toBe('1')
    ;(el().querySelector('wd-counter button:last-of-type') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(kinds()).toEqual(['wd-note'])
    expect(dock.count()).toBe(1)
  })

  it('destroying a widget runs ngOnDestroy (no leaked timers) and removes its DOM', () => {
    const a = dock.add('clock'), b = dock.add('clock')
    expect(ClockWidget.activeTimers).toBe(2)
    expect(dock.remove(a)).toBeTrue()
    expect(ClockWidget.activeTimers).toBe(1)
    expect(el().querySelectorAll('wd-clock').length).toBe(1)
    expect(dock.remove(a)).toBeFalse()                 // removing twice is harmless
    dock.remove(b)
    expect(ClockWidget.activeTimers).toBe(0)
  })

  it('destroying the dock destroys every widget it created', () => {
    dock.add('clock'); dock.add('clock'); dock.add('note')
    expect(ClockWidget.activeTimers).toBe(2)
    fixture.destroy()
    expect(ClockWidget.activeTimers).toBe(0)
  })

  it('moves widgets and keeps DOM order and the saved order in sync', () => {
    const c = dock.add('counter'); dock.add('note'); dock.add('clock')
    dock.move(c, 2)
    fixture.detectChanges()
    expect(kinds()).toEqual(['wd-note', 'wd-clock', 'wd-counter'])
    expect(JSON.parse(store.m.get(STORAGE_KEY)!).map((w: any) => w.type)).toEqual(['note', 'clock', 'counter'])
    expect(() => dock.move(c, 9)).toThrow()
    expect(() => dock.move(999, 0)).toThrow()
  })

  it('rejects unknown widget types, including prototype keys', () => {
    for (const bad of ['nope', '__proto__', 'constructor', 'toString', '']) expect(() => dock.add(bad)).toThrowError(/unknown widget type/)
    expect(dock.count()).toBe(0)
  })

  it('only allow-listed, correctly typed inputs are applied (the rest is dropped)', () => {
    dock.add('note', { text: 123, evil: 'x', __proto__: { text: 'p' }, constructor: 'c' })
    dock.add('counter', { value: '7', text: 'x' })
    dock.add('counter', { value: Infinity })
    dock.add('note', { text: 'y'.repeat(500) })
    fixture.detectChanges()
    const snap = dock.snapshot()
    expect(snap[0].inputs).toEqual({ text: '' })        // wrong type ignored -> default
    expect(snap[1].inputs).toEqual({ value: 0 })
    expect(snap[2].inputs).toEqual({ value: 0 })
    expect((snap[3].inputs['text'] as string).length).toBe(200)
  })

  it('update() refuses inputs that are not allowed or have the wrong type', () => {
    const id = dock.add('counter')
    expect(() => dock.update(id, 'closeRequested', 1)).toThrow()
    expect(() => dock.update(id, 'value', 'text' as any)).toThrow()
    expect(() => dock.update(999, 'value', 1)).toThrow()
  })

  it('text is rendered as text, never as HTML', () => {
    dock.add('note', { text: '<img src=x onerror=alert(1)>' })
    fixture.detectChanges()
    expect(el().querySelector('img')).toBeNull()
    expect(el().querySelector('.n')!.textContent).toBe('<img src=x onerror=alert(1)>')
  })

  it('caps the number of widgets', () => {
    for (let i = 0; i < MAX_WIDGETS; i++) dock.add('note')
    expect(() => dock.add('note')).toThrowError(/full/)
  })

  it('persists the layout and restores it into a fresh dock', () => {
    dock.add('counter', { value: 3 }); dock.add('note', { text: 'hi' })
    const saved = store.m.get(STORAGE_KEY)!
    fixture.destroy()

    fixture = TestBed.createComponent(DockComponent)
    dock = fixture.componentInstance
    dock.storage = fakeStorage(saved)
    fixture.detectChanges()
    expect(dock.restore()).toBe(2)
    fixture.detectChanges()
    expect(kinds()).toEqual(['wd-counter', 'wd-note'])
    expect(el().querySelector('.v')!.textContent).toBe('3')
  })

  it('restore ignores corrupt, hostile or oversized storage instead of throwing', () => {
    for (const junk of ['{not json', 'null', '{"a":1}', '"str"', '[1,2,3]', '[{"type":"nope"}]', '[{"type":"__proto__","inputs":{}}]', '[null]']) {
      dock.storage = fakeStorage(junk)
      expect(dock.restore()).toBe(0, junk)
    }
    expect(dock.count()).toBe(0)
    dock.storage = fakeStorage(JSON.stringify(Array.from({ length: 100 }, () => ({ type: 'note', inputs: { text: 'a' } }))))
    expect(dock.restore()).toBe(MAX_WIDGETS)
  })

  it('a storage that throws does not break adding widgets', () => {
    dock.storage = { getItem: () => null, setItem: () => { throw new Error('quota') } }
    expect(() => dock.add('note')).not.toThrow()
  })

  it('sanitizeInputs handles non-object input', () => {
    expect(sanitizeInputs('note', null)).toEqual({})
    expect(sanitizeInputs('note', [1])).toEqual({})
    expect(sanitizeInputs('note', 'x')).toEqual({})
  })
})
