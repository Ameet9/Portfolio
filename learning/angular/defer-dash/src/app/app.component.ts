import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { DEFAULT_WIDGETS, type WidgetSpec } from './data'
import { ChartWidgetComponent } from './chart-widget'
import { CommentsWidgetComponent } from './comments-widget'
import { RecsWidgetComponent } from './recs-widget'
import { StatusBadgeComponent } from './status-badge'
import { TableWidgetComponent } from './table-widget'

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartWidgetComponent, TableWidgetComponent, CommentsWidgetComponent, RecsWidgetComponent, StatusBadgeComponent],
  styles: [`.tall { height: 1400px; } .ph { padding: 1rem; border: 1px dashed #999; } section { margin: 1rem 0; }`],
  template: `
    <main style="font-family: system-ui; max-width: 720px; margin: 0 auto">
      <h1>DeferDash</h1>
      <label><input type="checkbox" id="recs-toggle" [checked]="showRecs()" (change)="showRecs.set(!showRecs())" /> enable recommendations</label>
      <button id="reverse" (click)="reverse()">reverse widgets</button>

      @for (w of widgets(); track w.id) {
        <section [attr.data-widget]="w.id">
          <h2>{{ w.title }} <app-status-badge [status]="w.status" /></h2>

          @switch (w.kind) {
            @case ('chart') {
              <!-- default trigger: when the browser is idle -->
              @defer {
                <app-chart-widget />
              } @placeholder {
                <div class="ph">chart placeholder</div>
              } @loading (after 100ms; minimum 500ms) {
                <div class="ph">loading chart…</div>
              } @error {
                <div class="ph">chart failed to load</div>
              }
            }
            @case ('table') {
              <!-- on interaction: nothing is downloaded until the user clicks the placeholder -->
              @defer (on interaction) {
                <app-table-widget />
              } @placeholder {
                <button class="ph" type="button">Load accounts table</button>
              } @loading {
                <div class="ph">loading table…</div>
              } @error {
                <div class="ph">table failed to load</div>
              }
            }
            @case ('comments') {
              <div class="tall" aria-hidden="true">(scroll down)</div>
              @defer (on viewport) {
                <app-comments-widget />
              } @placeholder {
                <div class="ph">comments placeholder</div>
              } @loading {
                <div class="ph">loading comments…</div>
              } @error {
                <div class="ph">comments failed to load</div>
              }
            }
            @case ('recs') {
              @defer (when showRecs()) {
                <app-recs-widget />
              } @placeholder {
                <div class="ph">tick "enable recommendations" to load</div>
              } @error {
                <div class="ph">recommendations failed to load</div>
              }
            }
          }
        </section>
      } @empty {
        <p>No widgets</p>
      }
    </main>
  `,
})
export class AppComponent {
  readonly widgets = signal<WidgetSpec[]>(DEFAULT_WIDGETS)
  readonly showRecs = signal(false)

  reverse(): void {
    this.widgets.update((w) => [...w].reverse())
  }
}
