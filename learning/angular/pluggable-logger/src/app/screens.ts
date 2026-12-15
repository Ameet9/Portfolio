import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LOGGER_SINKS, LoggerService, NoopLoggerSink, provideLogging } from './logger';

/** The same component class in both screens. Which logger it gets depends on WHERE it sits in the injector tree. */
@Component({
  selector: 'app-actions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="logger.info('Action A clicked')">Do Action A</button>
    <button type="button" (click)="logger.warn('Action B is slow')">Do Action B</button>
    <button type="button" (click)="logger.error('Action C failed\\nforged line?')">Do Action C (error)</button>
  `,
})
export class ActionsComponent {
  protected readonly logger = inject(LoggerService);
}

/** Shows what each sink visible from here has received. */
@Component({
  selector: 'app-sink-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (s of sinks; track s.name) {
      <div class="sink">
        <strong>{{ s.name }}</strong> <span class="count">{{ count(s) }} received</span>
        <ol reversed>@for (e of last(s); track e.at + e.msg) { <li [class]="e.level">{{ e.level }}: {{ e.msg }}</li> }</ol>
      </div>
    } @empty { <p>no sinks provided: logging is a safe no-op</p> }
  `,
  styles: [`.sink { margin: .4rem 0; } .count { color: #55606e; font-size: .85rem; } ol { margin: .2rem 0; padding-left: 1.4rem; font-size: .85rem; }
            .warn { color: #8a5a00; } .error { color: #b3261e; }`],
})
export class SinkPanelComponent {
  protected readonly sinks = (inject(LOGGER_SINKS, { optional: true }) ?? []) as Array<{ name: string; entries?: () => readonly { msg: string; level: string; at: number }[] }>;
  protected count(s: { entries?: () => readonly unknown[] }): number { return s.entries?.().length ?? 0; }
  protected last(s: { entries?: () => readonly { msg: string; level: string; at: number }[] }) { return (s.entries?.() ?? []).slice(-4); }
}

/** Uses the app-level sinks: console + remote. Declares no providers at all. */
@Component({
  selector: 'app-normal-screen',
  standalone: true,
  imports: [ActionsComponent, SinkPanelComponent],
  template: `<section><h2>Screen 1: app-level sinks</h2><app-actions /><app-sink-panel /></section>`,
})
export class NormalScreenComponent {}

/**
 * Overrides the logging config for this subtree only. Two things are needed, and the second is the classic gotcha:
 *  1. a new multi provider for LOGGER_SINKS (it SHADOWS the parent's array, it does not merge with it), and
 *  2. LoggerService re-provided here, because the root instance was already built with the root sinks.
 */
@Component({
  selector: 'app-quiet-screen',
  standalone: true,
  imports: [ActionsComponent, SinkPanelComponent],
  providers: provideLogging(NoopLoggerSink),
  template: `<section><h2>Screen 2: quiet (component-level override)</h2><app-actions /><app-sink-panel /></section>`,
})
export class QuietScreenComponent {}
