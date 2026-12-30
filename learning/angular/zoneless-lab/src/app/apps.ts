import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { WidgetPlain, WidgetSignal } from './widgets'

const INDEXES = Array.from({ length: 20 }, (_, i) => i)

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [WidgetPlain],
  template: `
    <section [class.dark]="dark">
      <h1>Plain fields, default change detection</h1>
      <button (click)="dark = !dark">Toggle dark mode</button>
      <div class="grid">@for (i of indexes; track i) { <app-widget-plain [index]="i" /> }</div>
    </section>`,
  styles: [`.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:.5rem;margin-top:.8rem} .dark{background:#222;color:#eee;padding:.6rem}`],
})
export class PlainApp {
  indexes = INDEXES
  dark = false
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [WidgetSignal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [class.dark]="dark()">
      <h1>Signals + OnPush</h1>
      <button (click)="dark.set(!dark())">Toggle dark mode</button>
      <div class="grid">@for (i of indexes; track i) { <app-widget-signal [index]="i" /> }</div>
    </section>`,
  styles: [`.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:.5rem;margin-top:.8rem} .dark{background:#222;color:#eee;padding:.6rem}`],
})
export class SignalApp {
  indexes = INDEXES
  dark = signal(false)
}
