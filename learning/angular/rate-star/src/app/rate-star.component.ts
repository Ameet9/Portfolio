import { ChangeDetectionStrategy, Component, booleanAttribute, computed, effect, forwardRef, input, numberAttribute, signal } from '@angular/core'
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms'

/**
 * Star rating that is a real form control.
 *   ControlValueAccessor  = how forms talk to the component   (writeValue in, onChange/onTouched out, disabled)
 *   Validator             = how the component reports validity (a SEPARATE interface, registered via NG_VALIDATORS)
 */
@Component({
  selector: 'app-rate-star',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => RateStarComponent), multi: true }, // forwardRef: the class is not defined yet when the decorator runs
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => RateStarComponent), multi: true },
  ],
  template: `
    <div class="stars" role="radiogroup" [attr.aria-label]="label()" [attr.aria-disabled]="disabled()" [attr.aria-required]="required()"
         (focusout)="onBlur($event)" (mouseleave)="hover.set(0)">
      @for (n of stars(); track n) {
        <span class="star" role="radio" data-star
              [attr.aria-checked]="value() === n" [attr.aria-label]="n + ' of ' + max()"
              [attr.tabindex]="tabIndexFor(n)" [class.on]="n <= shown()" [class.hover]="hover() > 0 && n <= hover()"
              (click)="select(n)" (mouseenter)="!disabled() && hover.set(n)" (keydown)="onKey($event, n)">{{ n <= shown() ? '★' : '☆' }}</span>
      }
    </div>
  `,
  styles: [`.star{cursor:pointer;font-size:1.6rem;color:#d9a400;user-select:none}.star.hover{opacity:.7}:host(.disabled) .star{cursor:default;opacity:.4}`],
  host: { '[class.disabled]': 'disabled()' },
})
export class RateStarComponent implements ControlValueAccessor, Validator {
  max = input(5, { transform: numberAttribute })
  required = input(false, { transform: booleanAttribute })
  clearable = input(false, { transform: booleanAttribute })
  label = input('Rating')

  /** What the control currently holds (may be out of range if a caller patched a bad value; validator reports it). */
  readonly value = signal<number | null>(null)
  readonly disabled = signal(false)
  readonly hover = signal(0)
  readonly stars = computed(() => Array.from({ length: Math.max(0, Math.floor(this.max())) }, (_, i) => i + 1))
  /** Stars drawn filled: hover preview wins, otherwise the value clamped to the visible range. */
  readonly shown = computed(() => (this.hover() > 0 ? this.hover() : Math.min(Math.max(0, Math.floor(this.value() ?? 0)), this.max())))

  private onChange: (v: number | null) => void = () => {}
  private onTouched: () => void = () => {}
  private onValidatorChange: () => void = () => {}

  constructor() {
    // required/max changed -> tell the form to re-run validation (otherwise it keeps the stale verdict)
    effect(() => { this.required(); this.max(); this.onValidatorChange() })
  }

  // ---- ControlValueAccessor ----------------------------------------------------------
  writeValue(v: unknown): void {                     // forms -> component. Must NOT call onChange (that would echo back and loop).
    this.value.set(typeof v === 'number' && Number.isFinite(v) ? v : null)
  }
  registerOnChange(fn: (v: number | null) => void): void { this.onChange = fn }
  registerOnTouched(fn: () => void): void { this.onTouched = fn }
  setDisabledState(isDisabled: boolean): void { this.disabled.set(isDisabled); if (isDisabled) this.hover.set(0) }

  // ---- Validator (separate concern) ----------------------------------------------------
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn }
  validate(control: AbstractControl): ValidationErrors | null {
    const v = control.value
    if (v === null || v === undefined || v === 0) return this.required() ? { required: true } : null
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > this.max()) return { range: { min: 1, max: this.max(), actual: v } }
    return null
  }

  // ---- user interaction (component -> forms) ----------------------------------------------
  select(n: number): void {
    if (this.disabled()) return
    const next = this.clearable() && this.value() === n ? 0 : n
    this.value.set(next)
    this.onChange(next)                              // forget this line and form.value never updates: the classic CVA bug
    this.onTouched()
  }

  onKey(e: KeyboardEvent, n: number): void {
    if (this.disabled()) return
    const cur = this.value() ?? 0
    const max = this.max()
    let next: number | null = null
    switch (e.key) {
      case 'ArrowRight': case 'ArrowUp': next = Math.min(max, cur + 1); break
      case 'ArrowLeft': case 'ArrowDown': next = Math.max(1, cur - 1); break
      case 'Home': next = 1; break
      case 'End': next = max; break
      case 'Enter': case ' ': next = n; break
      case 'Backspace': case 'Delete': if (this.clearable()) next = 0; break
      default: return
    }
    e.preventDefault()
    if (next === null) return
    if (e.key === 'Enter' || e.key === ' ') this.select(next)
    else { this.value.set(next); this.onChange(next); this.onTouched() }
    queueMicrotask(() => (e.currentTarget as HTMLElement | null)?.parentElement?.querySelector<HTMLElement>('[tabindex="0"]')?.focus())
  }

  onBlur(e: FocusEvent): void {
    const group = e.currentTarget as HTMLElement
    if (!group.contains(e.relatedTarget as Node | null)) this.onTouched()   // touched when focus leaves the whole group, not between stars
  }

  tabIndexFor(n: number): number {                    // roving tabindex: exactly one tab stop
    if (this.disabled()) return -1
    const v = this.value() ?? 0
    const stop = v >= 1 && v <= this.max() ? v : 1
    return n === stop ? 0 : -1
  }
}
