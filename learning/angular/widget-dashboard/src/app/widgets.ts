import { ChangeDetectionStrategy, Component, Input, OnDestroy, inject } from '@angular/core';
import { ACCENT_COLOR, WidgetBase } from './widget.base';

/** Test hook: counts destroyed widgets so specs can prove removal really destroys them. */
export const widgetLifecycle = { destroyed: 0 };

const SHELL_STYLES = `
  :host { display: block; border: 1px solid #d0d5dd; border-radius: 8px; padding: 12px; background: #fff; }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  h3 { margin: 0; font-size: 14px; }
  button { border: 0; background: none; cursor: pointer; font-size: 18px; }
`;

@Component({
  selector: 'app-stats-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header><h3>{{ title }}</h3><button type="button" aria-label="Remove widget" (click)="closed.emit()">×</button></header>
    <div class="value" [style.color]="accent">{{ value }}</div>
  `,
  styles: [SHELL_STYLES, `.value { font-size: 32px; font-weight: 700; }`],
})
export class StatsWidgetComponent extends WidgetBase implements OnDestroy {
  @Input() value: number | string = 0;
  readonly accent = inject(ACCENT_COLOR, { optional: true }) ?? 'inherit';
  ngOnDestroy(): void {
    widgetLifecycle.destroyed++;
  }
}

@Component({
  selector: 'app-todo-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header><h3>{{ title }}</h3><button type="button" aria-label="Remove widget" (click)="closed.emit()">×</button></header>
    <ul>@for (item of items; track $index) { <li>{{ item }}</li> }</ul>
  `,
  styles: [SHELL_STYLES, `ul { margin: 0; padding-left: 18px; }`],
})
export class TodoWidgetComponent extends WidgetBase implements OnDestroy {
  @Input() items: string[] = [];
  ngOnDestroy(): void {
    widgetLifecycle.destroyed++;
  }
}

@Component({
  selector: 'app-weather-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header><h3>{{ title }}</h3><button type="button" aria-label="Remove widget" (click)="closed.emit()">×</button></header>
    <p>{{ city }}: {{ tempC }}°C, {{ summary }}</p>
  `,
  styles: [SHELL_STYLES],
})
export class WeatherWidgetComponent extends WidgetBase implements OnDestroy {
  @Input() city = '';
  @Input() tempC = 0;
  @Input() summary = '';
  ngOnDestroy(): void {
    widgetLifecycle.destroyed++;
  }
}
