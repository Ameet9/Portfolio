import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { Router } from '@angular/router'
import { experienceErrors } from './wizard.model'
import { WizardStateService } from './wizard-state.service'

@Component({
  selector: 'ff-experience', standalone: true, imports: [ReactiveFormsModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Step 2 of 3 · Experience</h2>
    <form [formGroup]="form" (ngSubmit)="next()">
      <label>Years of experience <input formControlName="yearsExperience" type="number" min="0" max="60" /></label>
      <label>Current role <input formControlName="currentRole" /></label>
      <label>Summary <textarea formControlName="summary" rows="4"></textarea></label>
      @if (showErrors) { <ul role="alert">@for (e of errors(); track e) { <li>{{ e }}</li> }</ul> }
      <button type="button" (click)="back()">Back</button> <button type="submit">Next</button>
    </form>`,
})
export class ExperienceComponent {
  private readonly wiz = inject(WizardStateService)
  private readonly router = inject(Router)
  showErrors = false
  readonly form = new FormGroup({
    yearsExperience: new FormControl<number | null>(this.wiz.formData().yearsExperience),
    currentRole: new FormControl(this.wiz.formData().currentRole, { nonNullable: true }),
    summary: new FormControl(this.wiz.formData().summary, { nonNullable: true }),
  })

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => this.wiz.updateStep(this.form.getRawValue()))
  }

  errors(): string[] { return experienceErrors({ ...this.wiz.formData(), ...this.form.getRawValue() }) }
  back(): void { void this.router.navigate(['/step', 1]) }
  next(): void {
    this.showErrors = true
    if (this.errors().length === 0) void this.router.navigate(['/step', 3])
  }
}
