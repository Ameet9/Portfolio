import { AsyncPipe } from '@angular/common'
import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { ThemeService } from './theme.service'

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AsyncPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; min-height: 100vh; padding: 2rem; font-family: system-ui, sans-serif; background: var(--bg); color: var(--fg); transition: background .2s, color .2s; }
    .card { max-width: 28rem; padding: 1.25rem; border: 1px solid var(--border); border-radius: .75rem; background: var(--card); }
    button { font: inherit; padding: .5rem .9rem; border-radius: .5rem; border: 1px solid var(--border); background: var(--accent); color: var(--accent-fg); cursor: pointer; }
    button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  `],
  template: `
    <h1>ThemeForge</h1>
    <div class="card">
      <p>Choice: <strong data-testid="mode">{{ theme.mode$ | async }}</strong> · showing: <strong data-testid="resolved">{{ theme.resolved$ | async }}</strong></p>
      <button type="button" (click)="theme.cycle()" [attr.aria-label]="'Theme: ' + (theme.mode$ | async) + '. Click to change.'">Switch theme</button>
    </div>`,
})
export class AppComponent {
  readonly theme = inject(ThemeService)
}
