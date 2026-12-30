import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { Router } from '@angular/router'
import { WizardStateService } from './wizard-state.service'

@Component({
  selector: 'ff-review', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Step 3 of 3 · Review &amp; submit</h2>
    @if (wiz.submitted()) {
      <p role="status" data-testid="done">Application submitted. Thank you!</p>
    } @else {
      <dl>
        <dt>Name</dt><dd data-testid="name">{{ wiz.formData().fullName }}</dd>
        <dt>Email</dt><dd data-testid="email">{{ wiz.formData().email }}</dd>
        <dt>Experience</dt><dd data-testid="years">{{ wiz.formData().yearsExperience }} years</dd>
        <dt>Role</dt><dd data-testid="role">{{ wiz.formData().currentRole }}</dd>
        <dt>Summary</dt><dd data-testid="summary">{{ wiz.formData().summary }}</dd>
      </dl>
      @if (failed) { <p role="alert">Submit failed. Your answers are still saved; try again.</p> }
      <button type="button" (click)="back()">Back</button>
      <button type="button" (click)="submit()" [disabled]="wiz.submitting()">{{ wiz.submitting() ? 'Submitting…' : 'Submit' }}</button>
    }`,
})
export class ReviewComponent {
  readonly wiz = inject(WizardStateService)
  private readonly router = inject(Router)
  failed = false
  back(): void { void this.router.navigate(['/step', 2]) }
  async submit(): Promise<void> { this.failed = !(await this.wiz.submit()) && !this.wiz.submitted() }
}
