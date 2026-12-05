import {
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  Injector,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewContainerRef,
} from '@angular/core';
import { DEFAULT_LAYOUT, STORAGE_KEY, WIDGET_REGISTRY, WidgetConfig, parseLayout } from './widget-registry';
import { ACCENT_COLOR, WidgetBase } from './widget.base';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main style="max-width: 720px; margin: 24px auto; font-family: system-ui, sans-serif">
      <h1>Widget dashboard</h1>
      <div class="toolbar">
        @for (type of types; track type) {
          <button type="button" (click)="add(type)">+ {{ type }}</button>
        }
        <button type="button" (click)="reset()">Reset</button>
      </div>
      <p data-testid="count">{{ count }} widget(s)</p>
      <div class="grid"><ng-container #widgetHost></ng-container></div>
    </main>
  `,
  styles: [`
    .toolbar { display: flex; gap: 8px; margin-bottom: 8px; }
    .grid { display: grid; gap: 12px; }
  `],
})
export class DashboardComponent implements OnInit, OnDestroy {
  @ViewChild('widgetHost', { read: ViewContainerRef, static: true }) private host!: ViewContainerRef;

  readonly types = Object.keys(WIDGET_REGISTRY);
  private layout: WidgetConfig[] = [];
  /** Every ComponentRef we create stays alive until destroy() is called, so we must track them. */
  private readonly refs = new Map<string, ComponentRef<WidgetBase>>();
  private nextId = 1;

  constructor(private readonly injector: Injector) {}

  get count(): number {
    return this.layout.length;
  }

  ngOnInit(): void {
    this.layout = parseLayout(this.read()) ?? structuredClone(DEFAULT_LAYOUT);
    this.nextId = this.layout.length + 1;
    this.layout.forEach((config) => this.mount(config));
  }

  add(type: string): void {
    if (!Object.hasOwn(WIDGET_REGISTRY, type)) return;
    const config: WidgetConfig = { id: this.freshId(), type, inputs: { title: `New ${type}` } };
    this.layout = [...this.layout, config];
    this.mount(config);
    this.persist();
  }

  remove(id: string): void {
    const ref = this.refs.get(id);
    if (!ref) return;
    ref.destroy(); // detaches DOM, runs ngOnDestroy, stops change detection for it
    this.refs.delete(id);
    this.layout = this.layout.filter((w) => w.id !== id);
    this.persist();
  }

  /** Imperative input update: the dynamic equivalent of a [value]="..." template binding. */
  update(id: string, name: string, value: unknown): void {
    const ref = this.refs.get(id);
    const config = this.layout.find((w) => w.id === id);
    if (!ref || !config) return;
    ref.setInput(name, value);
    config.inputs = { ...config.inputs, [name]: value };
    this.persist();
  }

  reset(): void {
    this.layout.slice().forEach((w) => this.remove(w.id));
    this.layout = structuredClone(DEFAULT_LAYOUT);
    this.layout.forEach((config) => this.mount(config));
    this.persist();
  }

  ngOnDestroy(): void {
    this.refs.forEach((ref) => ref.destroy());
    this.refs.clear();
  }

  private mount(config: WidgetConfig): void {
    const component = WIDGET_REGISTRY[config.type];
    // Custom injector: widgets can inject ACCENT_COLOR even though nothing in a template provides it.
    const injector = Injector.create({
      providers: [{ provide: ACCENT_COLOR, useValue: '#2563eb' }],
      parent: this.injector,
    });
    const ref = this.host.createComponent(component, { injector });
    for (const [name, value] of Object.entries(config.inputs)) ref.setInput(name, value);
    ref.instance.closed.subscribe(() => this.remove(config.id));
    this.refs.set(config.id, ref);
  }

  private freshId(): string {
    let id: string;
    do id = `w${this.nextId++}`;
    while (this.refs.has(id));
    return id;
  }

  private read(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null; // storage blocked (private mode / policy)
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.layout));
    } catch {
      /* quota or blocked: the dashboard still works, it just won't remember its layout */
    }
  }
}
