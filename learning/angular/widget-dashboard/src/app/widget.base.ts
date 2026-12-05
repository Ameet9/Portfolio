import { Directive, EventEmitter, InjectionToken, Input, Output } from '@angular/core';

/** Provided by the dashboard through a custom Injector: shows DI for components made outside a template. */
export const ACCENT_COLOR = new InjectionToken<string>('ACCENT_COLOR');

@Directive()
export abstract class WidgetBase {
  @Input() title = '';
  @Output() closed = new EventEmitter<void>();
}
