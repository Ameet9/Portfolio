import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DashboardComponent } from './dashboard.component';
import { STORAGE_KEY, parseLayout } from './widget-registry';
import { widgetLifecycle } from './widgets';

describe('DashboardComponent (dynamic widgets)', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const widgets = () => Array.from(el().querySelectorAll('app-stats-widget, app-todo-widget, app-weather-widget'));

  function create(): DashboardComponent {
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    localStorage.clear();
    widgetLifecycle.destroyed = 0;
  });

  it('builds widgets from config data, passing inputs imperatively', () => {
    create();
    expect(widgets().map((w) => w.tagName.toLowerCase())).toEqual(['app-stats-widget', 'app-todo-widget', 'app-weather-widget']);
    expect(el().querySelector('.value')?.textContent).toContain('42');
    expect(el().querySelectorAll('li').length).toBe(2);
  });

  it('resolves providers from the custom injector passed to createComponent', () => {
    create();
    expect((el().querySelector('.value') as HTMLElement).style.color).toBe('rgb(37, 99, 235)');
  });

  it('setInput updates a live widget (and OnPush still re-renders)', () => {
    const dash = create();
    dash.update('w1', 'value', 99);
    fixture.detectChanges();
    expect(el().querySelector('.value')?.textContent).toContain('99');
  });

  it('remove destroys the component: DOM gone and ngOnDestroy ran', () => {
    const dash = create();
    dash.remove('w1');
    fixture.detectChanges();
    expect(widgets().length).toBe(2);
    expect(widgetLifecycle.destroyed).toBe(1);
    expect(dash.count).toBe(2);
  });

  it('the widget\'s own close button removes it', () => {
    create();
    (el().querySelector('button[aria-label="Remove widget"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(widgets().length).toBe(2);
  });

  it('adds widgets with unique ids and ignores unknown types', () => {
    const dash = create();
    dash.add('stats');
    dash.add('stats');
    dash.add('__proto__');
    dash.add('constructor');
    fixture.detectChanges();
    expect(widgets().length).toBe(5);
    const ids = (JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { id: string }[]).map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('persists layout and restores it on next load', () => {
    create().remove('w2');
    fixture.destroy();
    create();
    expect(widgets().length).toBe(2);
    expect(el().querySelector('app-todo-widget')).toBeNull();
  });

  it('ignores corrupt or hostile storage and falls back to defaults', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    create();
    expect(widgets().length).toBe(3);
  });

  it('parseLayout drops unknown types, bad shapes, duplicate ids', () => {
    const raw = JSON.stringify([
      { id: 'a', type: 'stats', inputs: {} },
      { id: 'a', type: 'stats', inputs: {} },
      { id: 'b', type: 'evil', inputs: {} },
      { id: 'c', type: 'constructor', inputs: {} },
      { id: 'd', type: 'todo', inputs: [] },
      { id: 5, type: 'todo', inputs: {} },
      null,
    ]);
    expect(parseLayout(raw)?.map((w) => w.id)).toEqual(['a']);
    expect(parseLayout(null)).toBeNull();
    expect(parseLayout('"str"')).toBeNull();
  });

  it('destroys every remaining widget when the dashboard is destroyed (no leaks)', () => {
    create();
    fixture.destroy();
    expect(widgetLifecycle.destroyed).toBe(3);
  });

  it('reset restores the default layout', () => {
    const dash = create();
    dash.remove('w1');
    dash.add('todo');
    dash.reset();
    fixture.detectChanges();
    expect(widgets().length).toBe(3);
  });
});
