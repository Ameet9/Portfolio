import { ChangeDetectionStrategy, Component } from '@angular/core'

@Component({
  selector: 'app-recs-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ol class="recs">
    @for (r of recs; track r) {
      <li>{{ r }}</li>
    }
  </ol>`,
})
export class RecsWidgetComponent {
  readonly recs = ['Angular signals guide', 'Control flow migration', 'Deferrable views']
}
