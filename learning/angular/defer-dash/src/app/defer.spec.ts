import { ComponentFixture, DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing'
import { AppComponent } from './app.component'
import { DEFAULT_WIDGETS } from './data'
import { makeRows, makeSeries, toPolyline } from './widget-data'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until(pred: () => boolean, ms = 8000): Promise<void> {
  const end = performance.now() + ms
  while (!pred() && performance.now() < end) await sleep(25)
  if (!pred()) throw new Error('condition not met in time')
}
const q = (f: ComponentFixture<unknown>, sel: string) => (f.nativeElement as HTMLElement).querySelector(sel)
const qa = (f: ComponentFixture<unknown>, sel: string) => (f.nativeElement as HTMLElement).querySelectorAll(sel)

describe('widget-data', () => {
  it('is deterministic and validates its arguments', () => {
    expect(makeSeries(50, 3)).toEqual(makeSeries(50, 3))
    expect(makeSeries(50, 3)).not.toEqual(makeSeries(50, 4))
    expect(makeRows(10).length).toBe(10)
    expect(makeRows(10)[3].name).toBe('Account 3')
    expect(() => makeSeries(-1)).toThrowError(RangeError)
    expect(() => makeRows(1.5)).toThrowError(RangeError)
  })

  it('scales a polyline into the box, including degenerate series', () => {
    expect(toPolyline([], 100, 50)).toBe('')
    expect(toPolyline([5], 100, 50)).toBe('0.0,50.0') // single point: min == max, no division by zero
    expect(toPolyline([0, 10], 100, 50)).toBe('0.0,50.0 100.0,0.0') // lowest value at the bottom, highest at the top
    expect(toPolyline([3, 3, 3], 100, 50)).toBe('0.0,50.0 50.0,50.0 100.0,50.0')
  })
})

describe('DeferDash - block states (manual defer control)', () => {
  let fixture: ComponentFixture<AppComponent>

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [AppComponent], deferBlockBehavior: DeferBlockBehavior.Manual })
    fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
  })

  it('renders one section per widget with @for and a status badge per @switch case', () => {
    const sections = qa(fixture, 'section')
    expect(sections.length).toBe(4)
    expect(Array.from(sections).map((s) => s.getAttribute('data-widget'))).toEqual(['chart', 'table', 'comments', 'recs'])
    const badges = Array.from(qa(fixture, '.badge')).map((b) => b.textContent!.trim())
    expect(badges).toEqual(['● live', '◐ stale', '● live', '✕ error'])
  })

  it('starts every deferred widget in its placeholder, with none of the heavy components created', async () => {
    const blocks = await fixture.getDeferBlocks()
    expect(blocks.length).toBe(4)
    expect(q(fixture, 'app-chart-widget')).toBeNull()
    expect(q(fixture, 'app-table-widget')).toBeNull()
    expect(q(fixture, 'app-comments-widget')).toBeNull()
    expect(q(fixture, 'app-recs-widget')).toBeNull()
    expect(q(fixture, '[data-widget=chart]')!.textContent).toContain('chart placeholder')
    expect(q(fixture, '[data-widget=table] button')!.textContent).toContain('Load accounts table')
  })

  it('chart: placeholder -> loading -> complete, then the heavy component really renders 20 000 points', async () => {
    const [chart] = await fixture.getDeferBlocks()
    await chart.render(DeferBlockState.Loading)
    expect(q(fixture, '[data-widget=chart]')!.textContent).toContain('loading chart')
    await chart.render(DeferBlockState.Complete)
    expect(q(fixture, 'app-chart-widget')).not.toBeNull()
    const pts = q(fixture, 'polyline')!.getAttribute('points')!
    expect(pts.split(' ').length).toBe(20000)
    expect(q(fixture, '[data-widget=chart]')!.textContent).not.toContain('placeholder')
  })

  it('chart: the error block is shown when loading fails', async () => {
    const [chart] = await fixture.getDeferBlocks()
    await chart.render(DeferBlockState.Error)
    expect(q(fixture, '[data-widget=chart]')!.textContent).toContain('chart failed to load')
    expect(q(fixture, 'app-chart-widget')).toBeNull()
  })

  it('table, comments and recs render their content when their blocks complete', async () => {
    const blocks = await fixture.getDeferBlocks()
    await blocks[1].render(DeferBlockState.Complete)
    expect(qa(fixture, 'app-table-widget tr').length).toBe(3000)
    await blocks[2].render(DeferBlockState.Complete)
    expect(Array.from(qa(fixture, '.comments li')).map((l) => l.textContent)).toEqual(['Looks great', 'Ship it', 'Needs a test'])
    await blocks[3].render(DeferBlockState.Complete)
    expect(qa(fixture, '.recs li').length).toBe(3)
  })

  it('other widgets stay untouched when one block completes', async () => {
    const blocks = await fixture.getDeferBlocks()
    await blocks[2].render(DeferBlockState.Complete)
    expect(q(fixture, 'app-chart-widget')).toBeNull()
    expect(q(fixture, 'app-table-widget')).toBeNull()
    expect(q(fixture, 'app-recs-widget')).toBeNull()
  })

  it('@for track: reversing the list moves the existing DOM nodes instead of recreating them', () => {
    const before = Array.from(qa(fixture, 'section'))
    ;(q(fixture, '#reverse') as HTMLButtonElement).click()
    fixture.detectChanges()
    const after = Array.from(qa(fixture, 'section'))
    expect(after.map((s) => s.getAttribute('data-widget'))).toEqual(['recs', 'comments', 'table', 'chart'])
    expect(after).toEqual([...before].reverse()) // identical element objects, just reordered
  })

  it('@empty block shows when there are no widgets', () => {
    fixture.componentInstance.widgets.set([])
    fixture.detectChanges()
    expect(qa(fixture, 'section').length).toBe(0)
    expect(fixture.nativeElement.textContent).toContain('No widgets')
  })

  it('the default model is what the tests assume', () => {
    expect(DEFAULT_WIDGETS.map((w) => w.kind)).toEqual(['chart', 'table', 'comments', 'recs'])
  })
})

describe('DeferDash - real triggers in headless Chrome', () => {
  let fixture: ComponentFixture<AppComponent>

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AppComponent] }) // default behaviour: triggers are live
    fixture = TestBed.createComponent(AppComponent)
    document.body.appendChild(fixture.nativeElement) // IntersectionObserver needs the element in the real document
    fixture.detectChanges()
  })
  afterEach(() => fixture.nativeElement.remove())

  it('idle trigger (default): the chart loads on its own after the browser is idle', async () => {
    await until(() => { fixture.detectChanges(); return q(fixture, 'app-chart-widget') !== null })
    expect(q(fixture, 'polyline')).not.toBeNull()
  })

  it('on interaction: the table stays unloaded until the placeholder is clicked', async () => {
    await sleep(300)
    fixture.detectChanges()
    expect(q(fixture, 'app-table-widget')).toBeNull()
    ;(q(fixture, '[data-widget=table] button') as HTMLButtonElement).click()
    await until(() => { fixture.detectChanges(); return q(fixture, 'app-table-widget') !== null })
    expect(qa(fixture, 'app-table-widget tr').length).toBe(3000)
  })

  it('on viewport: comments stay unloaded while below the fold and load once scrolled into view', async () => {
    await sleep(400)
    fixture.detectChanges()
    expect(q(fixture, 'app-comments-widget')).toBeNull()
    ;(q(fixture, '[data-widget=comments] .ph') as HTMLElement).scrollIntoView()
    await until(() => { fixture.detectChanges(); return q(fixture, 'app-comments-widget') !== null })
    expect(qa(fixture, '.comments li').length).toBe(3)
  })

  it('when condition: recommendations load only after the checkbox enables them', async () => {
    await sleep(300)
    fixture.detectChanges()
    expect(q(fixture, 'app-recs-widget')).toBeNull()
    ;(q(fixture, '#recs-toggle') as HTMLInputElement).click()
    await until(() => { fixture.detectChanges(); return q(fixture, 'app-recs-widget') !== null })
    expect(qa(fixture, '.recs li').length).toBe(3)
  })
})
