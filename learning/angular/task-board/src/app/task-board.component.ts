import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, afterRender, computed, inject, signal } from '@angular/core';
import { OrderStorage } from './order-storage';
import { applyOrder, moveTask, toLogicalIndex } from './reorder';
import { StatusFilter, Task, filterTasks, generateTasks } from './task';

export const ROW_HEIGHT = 48;        // must equal the CSS row height exactly, or the scrollbar and visible range drift
export const TASK_COUNT = 5000;

@Component({
  selector: 'app-task-board',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScrollingModule, DragDropModule],
  template: `
    <header>
      <h1>Task board</h1>
      <div class="bar" role="group" aria-label="Status filter">
        @for (f of filters; track f) {
          <button type="button" [attr.aria-pressed]="filter() === f" (click)="filter.set(f)">{{ f }}</button>
        }
      </div>
      <label><input type="checkbox" [checked]="virtual()" (change)="virtual.set(!virtual())" /> virtual scroll</label>
      <button type="button" (click)="reset()">reset order</button>
      <p class="meta">{{ view().length }} of {{ tasks().length }} tasks shown<span id="dom-count"> · rows in DOM: {{ domRows() }}</span></p>
    </header>

    @if (virtual()) {
      <cdk-virtual-scroll-viewport class="list" [itemSize]="rowHeight" cdkDropList (cdkDropListDropped)="drop($event)">
        <div *cdkVirtualFor="let t of view(); trackBy: trackById" class="row" cdkDrag [cdkDragData]="t">
          <span class="grip" cdkDragHandle aria-hidden="true">⋮⋮</span>
          <span class="title">{{ t.title }}</span>
          <span class="badge" [attr.data-status]="t.status">{{ t.status }}</span>
        </div>
      </cdk-virtual-scroll-viewport>
    } @else {
      <div class="list plain" cdkDropList (cdkDropListDropped)="drop($event)">
        @for (t of view(); track t.id) {
          <div class="row" cdkDrag [cdkDragData]="t">
            <span class="grip" cdkDragHandle aria-hidden="true">⋮⋮</span>
            <span class="title">{{ t.title }}</span>
            <span class="badge" [attr.data-status]="t.status">{{ t.status }}</span>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; max-width: 640px; margin: 1rem auto; font-family: system-ui, sans-serif; }
    .bar { display: inline-flex; gap: .25rem; margin-right: 1rem; }
    button[aria-pressed='true'] { background: #2459d6; color: #fff; }
    .meta { color: #55606e; font-size: .85rem; }
    .list { display: block; height: 480px; border: 1px solid #ccd; overflow: auto; }
    .row { box-sizing: border-box; height: 48px; display: flex; align-items: center; gap: .75rem; padding: 0 .75rem;
           border-bottom: 1px solid #e3e6ea; background: #fff; }
    .grip { cursor: grab; color: #99a; user-select: none; }
    .title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .badge { font-size: .75rem; padding: .1rem .5rem; border-radius: 999px; background: #eef; }
    .badge[data-status='done'] { background: #d8f3dc; } .badge[data-status='in-progress'] { background: #fff1c2; }
    .cdk-drag-preview { box-sizing: border-box; box-shadow: 0 4px 14px rgba(0,0,0,.25); background: #fff; display: flex; align-items: center; gap: .75rem; padding: 0 .75rem; height: 48px; }
    .cdk-drag-placeholder { opacity: .3; }
    .cdk-drag-animating { transition: transform 200ms ease; }
  `],
})
export class TaskBoardComponent {
  private readonly storage = inject(OrderStorage);
  readonly rowHeight = ROW_HEIGHT;
  readonly filters: readonly StatusFilter[] = ['all', 'todo', 'in-progress', 'done'];

  readonly tasks = signal<Task[]>(applyOrder(generateTasks(TASK_COUNT), this.storage.load()));
  readonly filter = signal<StatusFilter>('all');
  readonly virtual = signal(true);
  readonly view = computed(() => filterTasks(this.tasks(), this.filter()));
  readonly domRows = signal(0);

  @ViewChild(CdkVirtualScrollViewport) private viewport?: CdkVirtualScrollViewport;

  readonly trackById = (_: number, t: Task) => t.id;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // Show how many rows really exist in the DOM (the whole point of virtual scrolling). Equal values don't notify.
    afterRender(() => this.domRows.set(host.querySelectorAll('.row').length));
  }

  drop(ev: CdkDragDrop<Task[]>): void {
    // CDK reports indices among the rows that exist in the DOM. With virtual scroll that is only the
    // rendered slice, so add where the slice starts to get the index into the filtered view.
    const start = this.virtual() ? (this.viewport?.getRenderedRange().start ?? 0) : 0;
    this.move(toLogicalIndex(start, ev.previousIndex), toLogicalIndex(start, ev.currentIndex));
  }

  /** Reorder by indices into the CURRENT (filtered) view, then persist. */
  move(fromInView: number, toInView: number): void {
    const next = moveTask(this.tasks(), this.view(), fromInView, toInView);
    this.tasks.set(next);
    this.storage.save(next.map((t) => t.id));
  }

  reset(): void {
    this.storage.clear();
    this.tasks.set(generateTasks(TASK_COUNT));
  }

}
