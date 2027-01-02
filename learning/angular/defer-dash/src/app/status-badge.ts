import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import type { WidgetStatus } from './data'

/** Uses @switch: one badge per status. Eager on purpose (tiny, above the fold). */
@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@switch (status()) {
    @case ('live') { <span class="badge live">● live</span> }
    @case ('stale') { <span class="badge stale">◐ stale</span> }
    @case ('error') { <span class="badge error">✕ error</span> }
    @default { <span class="badge unknown">?</span> }
  }`,
})
export class StatusBadgeComponent {
  readonly status = input.required<WidgetStatus | string>()
}
