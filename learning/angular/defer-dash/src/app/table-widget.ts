import { ChangeDetectionStrategy, Component } from '@angular/core'
import { makeRows } from './widget-data'

/** Deliberately heavy: 3 000 table rows. */
@Component({
  selector: 'app-table-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<table class="accounts"><tbody>
    @for (r of rows; track r.id) {
      <tr><td>{{ r.name }}</td><td>{{ r.amount }}</td></tr>
    } @empty {
      <tr><td>No rows</td></tr>
    }
  </tbody></table>`,
})
export class TableWidgetComponent {
  readonly rows = makeRows(3_000)
}
