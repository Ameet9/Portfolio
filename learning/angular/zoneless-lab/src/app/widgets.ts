import { ChangeDetectionStrategy, Component, Input, OnDestroy, OnInit, signal } from '@angular/core'
import { getMeter, widgetInterval } from './meter'

const meter = getMeter()

/** Baseline: plain field, default change detection. Relies on Zone.js to notice the setInterval. */
@Component({
  selector: 'app-widget-plain',
  standalone: true,
  template: `<div class="w"><b>#{{ index }}</b> {{ count }}{{ touch() }}</div>`,
  styles: [`.w{border:1px solid #8884;border-radius:6px;padding:.4rem;text-align:center}`],
})
export class WidgetPlain implements OnInit, OnDestroy {
  @Input() index = 0
  count = 0
  private timer: ReturnType<typeof setInterval> | undefined
  ngOnInit() { this.timer = setInterval(() => { this.count++; meter.updates++ }, widgetInterval(this.index)) }
  ngOnDestroy() { clearInterval(this.timer) }
  /** Called from the template: counts how many times this widget's view is evaluated. */
  touch() { meter.widgetChecks++; return '' }
}

/** Signal state + OnPush: Angular knows exactly which view a change belongs to. */
@Component({
  selector: 'app-widget-signal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="w"><b>#{{ index }}</b> {{ count() }}{{ touch() }}</div>`,
  styles: [`.w{border:1px solid #8884;border-radius:6px;padding:.4rem;text-align:center}`],
})
export class WidgetSignal implements OnInit, OnDestroy {
  @Input() index = 0
  readonly count = signal(0)
  private timer: ReturnType<typeof setInterval> | undefined
  ngOnInit() { this.timer = setInterval(() => { this.count.update((n) => n + 1); meter.updates++ }, widgetInterval(this.index)) }
  ngOnDestroy() { clearInterval(this.timer) }
  touch() { meter.widgetChecks++; return '' }
}

/** The "stale UI" trap: a plain field in an OnPush component. Fine with Zone.js only by luck of a parent check;
 *  in zoneless mode nothing schedules a refresh. Used by a test to show the failure mode. */
@Component({
  selector: 'app-widget-broken',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span id="v">{{ value }}</span>`,
})
export class WidgetBroken { value = 'initial' }
