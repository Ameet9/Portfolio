import { ChangeDetectorRef, provideExperimentalZonelessChangeDetection } from '@angular/core'
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing'
import { PlainApp, SignalApp } from './apps'
import { getMeter, rates, widgetInterval } from './meter'
import { WidgetBroken, WidgetSignal } from './widgets'

const meter = getMeter()
const reset = () => { meter.ticks = 0; meter.widgetChecks = 0; meter.updates = 0 }

describe('meter helpers', () => {
  it('computes per-second rates between snapshots', () => {
    const r = rates({ ticks: 10, widgetChecks: 100, updates: 5, mode: 'x' }, { ticks: 30, widgetChecks: 300, updates: 15, mode: 'x' }, 10)
    expect(r).toEqual({ ticksPerSec: 2, widgetChecksPerSec: 20, updatesPerSec: 1 })
  })
  it('rejects a non-positive window', () => {
    expect(() => rates(meter, meter, 0)).toThrow()
    expect(() => rates(meter, meter, -1)).toThrow()
  })
  it('spreads widget intervals within 200..999 ms and gives each widget a different cadence', () => {
    const all = Array.from({ length: 20 }, (_, i) => widgetInterval(i))
    expect(Math.min(...all)).toBeGreaterThanOrEqual(200)
    expect(Math.max(...all)).toBeLessThan(1000)
    expect(new Set(all).size).toBe(20)
  })
})

describe('zoneless mode', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideExperimentalZonelessChangeDetection()] }))

  it('a signal change updates the DOM with no zone involved', async () => {
    const f = TestBed.createComponent(WidgetSignal)
    await f.whenStable()
    expect(f.nativeElement.textContent).toContain('0')
    f.componentInstance.count.set(7)
    await f.whenStable()
    expect(f.nativeElement.textContent).toContain('7')
    f.destroy()
  })

  it('THE TRAP: a plain field changed in an OnPush component leaves the UI stale', async () => {
    const f = TestBed.createComponent(WidgetBroken)
    await f.whenStable()
    f.componentInstance.value = 'changed'
    await f.whenStable()
    expect(f.nativeElement.querySelector('#v').textContent).toBe('initial')   // nothing told Angular
  })

  it('...and an explicit markForCheck repairs it', async () => {
    const f = TestBed.createComponent(WidgetBroken)
    await f.whenStable()
    f.componentInstance.value = 'changed'
    f.componentRef.injector.get(ChangeDetectorRef).markForCheck()
    await f.whenStable()
    expect(f.nativeElement.querySelector('#v').textContent).toBe('changed')
  })

  it('the dark-mode signal toggles the class on click', async () => {
    const f: ComponentFixture<SignalApp> = TestBed.createComponent(SignalApp)
    await f.whenStable()
    const section = f.nativeElement.querySelector('section') as HTMLElement
    expect(section.classList.contains('dark')).toBeFalse()
    ;(f.nativeElement.querySelector('button') as HTMLButtonElement).click()
    await f.whenStable()
    expect(section.classList.contains('dark')).toBeTrue()
    f.destroy()
  })
})

describe('with zone.js: how many widget views are checked per data update', () => {
  // The headline claim, as a test: default CD re-checks all 20 widgets on every timer; signals + OnPush check one.
  function checksPerUpdate(app: typeof PlainApp | typeof SignalApp) {
    const f = TestBed.createComponent(app as never) as ComponentFixture<unknown>
    f.autoDetectChanges(true)
    reset()
    tick(5000)
    const ratio = meter.widgetChecks / meter.updates
    f.destroy(); discardPeriodicTasks()
    return { ratio, updates: meter.updates }
  }

  it('plain fields + default CD: every update checks all 20 widgets', fakeAsync(() => {
    const r = checksPerUpdate(PlainApp)
    expect(r.updates).toBeGreaterThan(50)
    expect(r.ratio).toBeGreaterThan(15)      // about 20; a few timers coincide in one tick
  }))

  it('signals + OnPush: about one widget check per update', fakeAsync(() => {
    const r = checksPerUpdate(SignalApp)
    expect(r.updates).toBeGreaterThan(50)
    expect(r.ratio).toBeLessThan(1.5)
  }))
})

describe('cleanup', () => {
  it('destroying a widget stops its interval (no more updates)', fakeAsync(() => {
    const f = TestBed.createComponent(WidgetSignal)
    f.detectChanges()
    reset(); tick(1000)
    expect(meter.updates).toBeGreaterThan(0)
    f.destroy(); reset(); tick(5000)
    expect(meter.updates).toBe(0)
  }))
})
