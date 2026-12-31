import { Component, ViewChild } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ControlValueAccessor, FormControl, FormGroup, FormsModule, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms'
import { RateStarComponent } from './rate-star.component'

@Component({
  standalone: true, imports: [ReactiveFormsModule, RateStarComponent],
  template: `<form [formGroup]="form"><app-rate-star formControlName="rating" [max]="max" [required]="required" [clearable]="clearable" /><button id="submit" [disabled]="form.invalid">go</button></form>`,
})
class Host {
  form = new FormGroup({ rating: new FormControl<number | null>(null) })
  max = 5; required = true; clearable = false
  @ViewChild(RateStarComponent) star!: RateStarComponent
}

@Component({ standalone: true, imports: [FormsModule, RateStarComponent], template: `<app-rate-star [(ngModel)]="rating" name="r" />` })
class NgModelHost { rating: number | null = 2 }

// The classic bug, on purpose: updates its own state but never calls the registered onChange.
@Component({
  selector: 'app-broken-star', standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: BrokenStar, multi: true }],
  template: `<button id="broken" (click)="v = 3">set 3 (internal only)</button>`,
})
class BrokenStar implements ControlValueAccessor {
  v = 0
  writeValue(v: number): void { this.v = v }
  registerOnChange(): void { /* stored nowhere, never called */ }
  registerOnTouched(): void {}
}
@Component({ standalone: true, imports: [ReactiveFormsModule, BrokenStar], template: `<app-broken-star [formControl]="c" />` })
class BrokenHost { c = new FormControl(0) }

function setup(cfg: Partial<Host> = {}): { f: ComponentFixture<Host>; host: Host; stars: () => HTMLElement[]; checked: () => number; ctl: FormControl } {
  const f = TestBed.createComponent(Host)
  Object.assign(f.componentInstance, cfg)
  f.detectChanges()
  const stars = () => Array.from(f.nativeElement.querySelectorAll('[data-star]')) as HTMLElement[]
  const checked = () => stars().findIndex((s) => s.getAttribute('aria-checked') === 'true') + 1
  return { f, host: f.componentInstance, stars, checked, ctl: f.componentInstance.form.controls.rating }
}
const click = (f: ComponentFixture<unknown>, el: HTMLElement) => { el.click(); f.detectChanges() }
const key = (f: ComponentFixture<unknown>, el: HTMLElement, k: string) => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); f.detectChanges() }

describe('RateStar (ControlValueAccessor)', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Host, NgModelHost, BrokenHost] }))

  it('renders max stars (default 5, configurable) all empty initially', () => {
    const { stars, checked } = setup()
    expect(stars().length).toBe(5); expect(checked()).toBe(0)
    expect(stars().every((s) => s.textContent!.trim() === '☆')).toBeTrue()
    expect(setup({ max: 3 }).stars().length).toBe(3)
  })

  it('forms -> component: patchValue / setValue / reset update the stars without echoing back through onChange', () => {
    const { f, checked, ctl, stars } = setup()
    let emissions = 0
    ctl.valueChanges.subscribe(() => emissions++)
    ctl.patchValue(4); f.detectChanges()
    expect(checked()).toBe(4); expect(stars().filter((s) => s.textContent!.trim() === '★').length).toBe(4)
    expect(emissions).toBe(1)                          // only the patch itself; writeValue did not call onChange
    ctl.setValue(2); f.detectChanges(); expect(checked()).toBe(2)
    ctl.reset(); f.detectChanges(); expect(checked()).toBe(0)
  })

  it('component -> forms: clicking a star updates form.value, marks dirty AND touched', () => {
    const { f, stars, ctl } = setup()
    click(f, stars()[2])
    expect(ctl.value).toBe(3); expect(ctl.dirty).toBeTrue(); expect(ctl.touched).toBeTrue()
    expect(f.componentInstance.form.value).toEqual({ rating: 3 })
  })

  it('NEGATIVE CONTROL: a component that never calls the registered onChange leaves form.value untouched', () => {
    const f = TestBed.createComponent(BrokenHost); f.detectChanges()
    f.nativeElement.querySelector('#broken').click(); f.detectChanges()
    expect(f.componentInstance.c.value).toBe(0)        // the form never heard about it
  })

  it('does not mark touched merely because the value was written programmatically', () => {
    const { f, ctl } = setup(); ctl.setValue(3); f.detectChanges()
    expect(ctl.touched).toBeFalse(); expect(ctl.dirty).toBeFalse()
  })

  it('touched when focus leaves the whole group, not when moving between stars', () => {
    const { f, stars, ctl } = setup()
    const group = f.nativeElement.querySelector('[role=radiogroup]') as HTMLElement
    group.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: stars()[1] })); f.detectChanges()
    expect(ctl.touched).toBeFalse()
    group.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body })); f.detectChanges()
    expect(ctl.touched).toBeTrue()
  })

  describe('validation (separate Validator interface)', () => {
    it('required: invalid until a rating is chosen, submit disabled', () => {
      const { f, stars, ctl } = setup()
      expect(ctl.errors).toEqual({ required: true })
      expect((f.nativeElement.querySelector('#submit') as HTMLButtonElement).disabled).toBeTrue()
      click(f, stars()[0])
      expect(ctl.errors).toBeNull()
      expect(f.componentInstance.form.valid).toBeTrue()
      expect((f.nativeElement.querySelector('#submit') as HTMLButtonElement).disabled).toBeFalse()
    })
    it('0 and null both count as "no rating"; not required => valid', () => {
      const { f, ctl, host } = setup({ required: false }); f.detectChanges()
      expect(ctl.errors).toBeNull()
      host.required = true; f.detectChanges(); ctl.updateValueAndValidity()
      ctl.setValue(0); expect(ctl.errors).toEqual({ required: true })
    })
    it('toggling [required] re-validates without any user input (registerOnValidatorChange wired)', () => {
      const { f, ctl, host } = setup({ required: false })
      expect(ctl.valid).toBeTrue()
      host.required = true; f.detectChanges()
      expect(ctl.errors).toEqual({ required: true })
    })
    it('out-of-range / fractional values patched from outside are reported (the stars alone would hide them)', () => {
      const { f, ctl, checked } = setup()
      ctl.patchValue(9); f.detectChanges()
      expect(ctl.errors).toEqual({ range: { min: 1, max: 5, actual: 9 } }); expect(checked()).toBe(0)
      ctl.patchValue(2.5); expect(ctl.errors?.['range']).toBeTruthy()
      ctl.patchValue(-1); expect(ctl.errors?.['range']).toBeTruthy()
      ctl.patchValue(5); expect(ctl.errors).toBeNull()
    })
    it('shrinking max re-validates the existing value', () => {
      const { f, ctl, host } = setup(); ctl.setValue(5); expect(ctl.valid).toBeTrue()
      host.max = 3; f.detectChanges()
      expect(ctl.errors?.['range']).toBeTruthy()
    })
    it('non-numeric garbage written to the control is tolerated by the view and rejected by the validator', () => {
      const { f, ctl, checked } = setup()
      ctl.setValue('abc' as unknown as number); f.detectChanges()
      expect(checked()).toBe(0); expect(ctl.errors?.['range']).toBeTruthy()
    })
  })

  describe('disabled state', () => {
    it('form.disable() blocks clicks and keys, exposes aria-disabled, removes tab stops; enable() restores', () => {
      const { f, stars, ctl } = setup(); ctl.setValue(2)
      ctl.disable(); f.detectChanges()
      const group = f.nativeElement.querySelector('[role=radiogroup]')
      expect(group.getAttribute('aria-disabled')).toBe('true'); expect(stars().every((s) => s.tabIndex === -1)).toBeTrue()
      click(f, stars()[4]); key(f, stars()[1], 'ArrowRight')
      expect(ctl.value).toBe(2)
      ctl.enable(); f.detectChanges()
      click(f, stars()[4]); expect(ctl.value).toBe(5)
    })
  })

  describe('clearable', () => {
    it('clicking the current rating again clears it (only when clearable)', () => {
      const a = setup(); click(a.f, a.stars()[2]); click(a.f, a.stars()[2]); expect(a.ctl.value).toBe(3)
      const b = setup({ clearable: true }); click(b.f, b.stars()[2]); click(b.f, b.stars()[2]); expect(b.ctl.value).toBe(0)
      expect(b.ctl.errors).toEqual({ required: true })
    })
  })

  describe('keyboard & accessibility', () => {
    it('radiogroup semantics, one roving tab stop, aria-checked on the selected star', () => {
      const { f, stars, ctl } = setup()
      expect(f.nativeElement.querySelector('[role=radiogroup]')).toBeTruthy()
      expect(stars().every((s) => s.getAttribute('role') === 'radio')).toBeTrue()
      expect(stars().filter((s) => s.tabIndex === 0).length).toBe(1); expect(stars()[0].tabIndex).toBe(0)
      ctl.setValue(4); f.detectChanges()
      expect(stars().filter((s) => s.tabIndex === 0).length).toBe(1); expect(stars()[3].tabIndex).toBe(0)
      expect(stars()[3].getAttribute('aria-checked')).toBe('true')
    })
    it('arrows, Home/End and Enter change the value and report it to the form; value stays within 1..max', () => {
      const { f, stars, ctl } = setup()
      key(f, stars()[0], 'ArrowRight'); expect(ctl.value).toBe(1)
      key(f, stars()[0], 'ArrowRight'); expect(ctl.value).toBe(2)
      key(f, stars()[0], 'ArrowLeft'); key(f, stars()[0], 'ArrowLeft'); key(f, stars()[0], 'ArrowLeft'); expect(ctl.value).toBe(1)
      key(f, stars()[0], 'End'); expect(ctl.value).toBe(5)
      key(f, stars()[0], 'ArrowRight'); expect(ctl.value).toBe(5)
      key(f, stars()[0], 'Home'); expect(ctl.value).toBe(1)
      key(f, stars()[3], 'Enter'); expect(ctl.value).toBe(4)
      key(f, stars()[0], 'x'); expect(ctl.value).toBe(4)
    })
    it('keyboard changes mark the control touched', () => {
      const { f, stars, ctl } = setup(); key(f, stars()[0], 'End'); expect(ctl.touched).toBeTrue()
    })
    it('Backspace clears only when clearable', () => {
      const a = setup({ clearable: true }); a.ctl.setValue(3); key(a.f, a.stars()[2], 'Backspace'); expect(a.ctl.value).toBe(0)
      const b = setup(); b.ctl.setValue(3); key(b.f, b.stars()[2], 'Backspace'); expect(b.ctl.value).toBe(3)
    })
  })

  describe('hover preview', () => {
    it('hover does nothing while disabled', () => {
      const { f, stars, ctl } = setup(); ctl.setValue(2); ctl.disable(); f.detectChanges()
      stars()[4].dispatchEvent(new MouseEvent('mouseenter')); f.detectChanges()
      expect(stars().filter((s) => s.textContent!.trim() === '★').length).toBe(2)
    })
    it('a too-large value fills at most max stars (display clamps, validator still complains)', () => {
      const { f, stars, ctl } = setup(); ctl.setValue(9); f.detectChanges()
      expect(stars().filter((s) => s.textContent!.trim() === '★').length).toBe(5); expect(ctl.errors?.['range']).toBeTruthy()
    })
    it('mouseenter previews fill without changing the value; mouseleave restores', () => {
      const { f, stars, ctl, checked } = setup(); ctl.setValue(2); f.detectChanges()
      stars()[3].dispatchEvent(new MouseEvent('mouseenter')); f.detectChanges()
      expect(stars().filter((s) => s.textContent!.trim() === '★').length).toBe(4); expect(ctl.value).toBe(2)
      f.nativeElement.querySelector('[role=radiogroup]').dispatchEvent(new MouseEvent('mouseleave')); f.detectChanges()
      expect(stars().filter((s) => s.textContent!.trim() === '★').length).toBe(2); expect(checked()).toBe(2)
    })
  })

  describe('other binding styles', () => {
    it('works with ngModel (template-driven forms) in both directions', async () => {
      const f = TestBed.createComponent(NgModelHost); f.detectChanges(); await f.whenStable(); f.detectChanges()
      const stars = () => Array.from(f.nativeElement.querySelectorAll('[data-star]')) as HTMLElement[]
      expect(stars().filter((s) => s.textContent!.trim() === '★').length).toBe(2)
      stars()[4].click(); f.detectChanges(); await f.whenStable()
      expect(f.componentInstance.rating).toBe(5)
    })
    it('standalone use without any form does not throw when clicked', () => {
      const f = TestBed.createComponent(RateStarComponent); f.detectChanges()
      expect(() => f.componentInstance.select(3)).not.toThrow(); expect(f.componentInstance.value()).toBe(3)
    })
    it('writeValue ignores non-numbers, NaN and Infinity (shows empty)', () => {
      const f = TestBed.createComponent(RateStarComponent); f.detectChanges()
      for (const bad of [null, undefined, 'x', NaN, Infinity, {}]) { f.componentInstance.writeValue(bad); expect(f.componentInstance.value()).toBeNull() }
    })
  })
})
