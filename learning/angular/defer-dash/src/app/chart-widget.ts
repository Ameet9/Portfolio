import { ChangeDetectionStrategy, Component } from '@angular/core'
import { makeSeries, toPolyline } from './widget-data'

/** Deliberately heavy: builds a 20 000-point series and a big SVG path when it is created. */
@Component({
  selector: 'app-chart-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg class="chart" viewBox="0 0 600 120" width="600" height="120" role="img" aria-label="revenue chart">
    <polyline fill="none" stroke="currentColor" [attr.points]="points" />
  </svg>
  <p class="meta">{{ count }} points</p>`,
})
export class ChartWidgetComponent {
  readonly count = 20_000
  readonly points = toPolyline(makeSeries(this.count), 600, 120)
}
