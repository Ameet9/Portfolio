import { NgTemplateOutlet } from '@angular/common';
import {
  AfterContentInit,
  ChangeDetectionStrategy,
  Component,
  ContentChildren,
  DestroyRef,
  QueryList,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TabComponent } from './tab.component';

/**
 * Parent discovers consumer-declared <app-tab> children with @ContentChildren and owns the
 * shared state (`activeIndex`): only one tab can be active, so it lives in the common ancestor.
 */
@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabs__list" role="tablist" (keydown)="onKeydown($event)">
      @for (tab of tabs(); track tab; let i = $index) {
        <button
          type="button"
          role="tab"
          [id]="'tab-' + i"
          [attr.aria-selected]="i === active()"
          [attr.aria-controls]="'panel-' + i"
          [attr.tabindex]="i === active() ? 0 : -1"
          [class.active]="i === active()"
          (click)="select(i)"
        >{{ tab.label() }}</button>
      }
    </div>
    @if (current(); as tab) {
      <div class="tabs__panel" role="tabpanel" [id]="'panel-' + active()" [attr.aria-labelledby]="'tab-' + active()">
        <ng-container *ngTemplateOutlet="tab.content" />
      </div>
    }
  `,
  styles: [`
    .tabs__list { display: flex; gap: 4px; border-bottom: 1px solid #d0d5dd; }
    button { border: 0; background: none; padding: 8px 14px; cursor: pointer; border-bottom: 2px solid transparent; }
    button.active { border-bottom-color: #2563eb; font-weight: 600; }
    .tabs__panel { padding: 12px 0; }
  `],
})
export class TabsComponent implements AfterContentInit {
  @ContentChildren(TabComponent) private readonly queried!: QueryList<TabComponent>;

  readonly tabs = signal<readonly TabComponent[]>([]);
  private readonly activeIndex = signal(0);
  /** Clamped so removing tabs at runtime can never leave an out-of-range index. */
  readonly active = computed(() => Math.min(this.activeIndex(), Math.max(this.tabs().length - 1, 0)));
  readonly current = computed(() => this.tabs()[this.active()] ?? null);

  private readonly destroyRef = inject(DestroyRef);

  ngAfterContentInit(): void {
    this.tabs.set(this.queried.toArray());
    // Tabs added/removed dynamically by the consumer (e.g. via @for).
    const sub = this.queried.changes.subscribe(() => this.tabs.set(this.queried.toArray()));
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  select(index: number): void {
    if (index >= 0 && index < this.tabs().length) this.activeIndex.set(index);
  }

  onKeydown(event: KeyboardEvent): void {
    const count = this.tabs().length;
    if (!count) return;
    const moves: Record<string, number> = {
      ArrowRight: (this.active() + 1) % count,
      ArrowLeft: (this.active() - 1 + count) % count,
      Home: 0,
      End: count - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.select(next);
    // currentTarget is null once dispatch ends, so capture the list before deferring.
    const list = event.currentTarget as HTMLElement;
    queueMicrotask(() => list.querySelector<HTMLElement>('[tabindex="0"]')?.focus());
  }
}
