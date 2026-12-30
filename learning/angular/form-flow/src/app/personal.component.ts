import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { Router } from '@angular/router'
import { personalErrors } from './wizard.model'
import { WizardStateService } from './wizard-state.service'

@Component({
  selector: 'ff-personal', standalone: true, imports: [ReactiveFormsModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Step 1 of 3 · Personal info</h2>
    <form [formGroup]="form" (ngSubmit)="next()">
      <label>Full name <input formControlName="fullName" autocomplete="name" /></label>
      <label>Email <input formControlName="email" type="email" autocomplete="email" /></label>
      @if (showErrors) { <ul role="alert">@for (e of errors(); track e) { <li>{{ e }}</li> }</ul> }
      <button type="submit">Next</button>
    </form>`,
})
export class PersonalComponent {
  private readonly wiz = inject(WizardStateService)
  private readonly router = inject(Router)
  showErrors = false
  // patch-on-init: the form is LOCAL; it starts from the shared snapshot
  readonly form = new FormGroup({
    fullName: new FormControl(this.wiz.formData().fullName, { nonNullable: true }),
    email: new FormControl(this.wiz.formData().email, { nonNullable: true }),
  })

  constructor() {
    // push-on-change: every edit goes to the shared state (validation lives in the pure model, so partial input is saved too: drafts survive a refresh)
    this.form.valueChanges.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => this.wiz.updateStep(this.form.getRawValue()))
  }

  errors(): string[] { return personalErrors({ ...this.wiz.formData(), ...this.form.getRawValue() }) }

  next(): void {
    this.showErrors = true
    if (this.errors().length === 0) void this.router.navigate(['/step', 2])
  }
}
