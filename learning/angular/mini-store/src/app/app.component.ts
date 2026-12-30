import { Component } from '@angular/core'
import { TodoFooterComponent, TodoFormComponent, TodoListComponent } from './components'

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [TodoFormComponent, TodoListComponent, TodoFooterComponent],
  template: `
    <main style="font-family: system-ui; max-width: 420px; margin: 24px auto">
      <h1>MiniStore</h1>
      <app-todo-form />
      <app-todo-list />
      <app-todo-footer />
    </main>
  `,
})
export class AppComponent {}
