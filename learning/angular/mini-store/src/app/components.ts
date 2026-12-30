import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { FILTERS, Filter, MAX_TEXT } from './todo.model'
import { TodoStore } from './todo.store'

// No ChangeDetectorRef, no async pipe, no unsubscribe: templates read signals and Angular tracks the dependencies.

@Component({
  selector: 'app-todo-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (submit)="submit($event)">
      <input name="text" [value]="draft()" (input)="draft.set($any($event.target).value)" [attr.maxlength]="max" placeholder="What needs doing?" aria-label="New todo" />
      <button type="submit">Add</button>
    </form>
  `,
})
export class TodoFormComponent {
  private readonly store = inject(TodoStore)
  readonly max = MAX_TEXT
  readonly draft = signal('')

  submit(e: Event): void {
    e.preventDefault()
    if (this.store.addTodo(this.draft())) this.draft.set('')
  }
}

@Component({
  selector: 'app-todo-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul>
      @for (t of store.visibleTodos(); track t.id) {
        <li [class.done]="t.done">
          <label><input type="checkbox" [checked]="t.done" (change)="store.toggleTodo(t.id)" /> {{ t.text }}</label>
          <button type="button" [attr.aria-label]="'Delete ' + t.text" (click)="store.removeTodo(t.id)">x</button>
        </li>
      } @empty {
        <li class="empty">Nothing here.</li>
      }
    </ul>
  `,
  styles: ['.done label { text-decoration: line-through; opacity: .6 } ul { padding: 0; list-style: none }'],
})
export class TodoListComponent {
  readonly store = inject(TodoStore)
}

@Component({
  selector: 'app-todo-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="count">{{ store.remaining() }} left, {{ store.completed() }} done</p>
    <nav>
      @for (f of filters; track f) {
        <button type="button" [attr.aria-pressed]="store.filter() === f" (click)="store.setFilter(f)">{{ f }}</button>
      }
    </nav>
    <button type="button" (click)="store.clearCompleted()" [disabled]="store.completed() === 0">Clear completed</button>
    <button type="button" (click)="store.undo()" [disabled]="!store.canUndo()">Undo</button>
    <button type="button" (click)="store.redo()" [disabled]="!store.canRedo()">Redo</button>
    <small class="last">last action: {{ store.lastAction() }}</small>
  `,
})
export class TodoFooterComponent {
  readonly store = inject(TodoStore)
  readonly filters: readonly Filter[] = FILTERS
}
