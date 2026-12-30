import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core'

/** Every widget emits `closeRequested`; the dock listens and destroys it. */
@Component({
  selector: 'wd-clock', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<strong>{{ label }}</strong> <span class="t">{{ now }}</span> <button (click)="closeRequested.emit()">×</button>`,
})
export class ClockWidget implements OnDestroy {
  @Input() label = 'Clock'
  @Output() closeRequested = new EventEmitter<void>()
  now = new Date(0).toISOString().slice(11, 19)
  static activeTimers = 0                               // observable leak counter used by tests
  private timer: ReturnType<typeof setInterval>
  constructor() { ClockWidget.activeTimers++; this.timer = setInterval(() => { this.now = new Date().toISOString().slice(11, 19) }, 1000) }
  ngOnDestroy() { clearInterval(this.timer); ClockWidget.activeTimers-- }
}

@Component({
  selector: 'wd-counter', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<strong>Counter</strong> <span class="v">{{ value }}</span> <button class="inc" (click)="value = value + 1">+</button> <button (click)="closeRequested.emit()">×</button>`,
})
export class CounterWidget {
  @Input() value = 0
  @Output() closeRequested = new EventEmitter<void>()
}

@Component({
  selector: 'wd-note', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<strong>Note</strong> <span class="n">{{ text }}</span> <button (click)="closeRequested.emit()">×</button>`,
})
export class NoteWidget {
  @Input() text = ''
  @Output() closeRequested = new EventEmitter<void>()
}
