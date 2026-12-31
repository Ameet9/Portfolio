import { Component } from '@angular/core'
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms'
import { JsonPipe, NgIf } from '@angular/common'
import { RateStarComponent } from './rate-star.component'

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ReactiveFormsModule, RateStarComponent, JsonPipe, NgIf],
  template: `
    <h1>RateStar</h1>
    <form [formGroup]="form" (ngSubmit)="submitted = form.value">
      <label>How was it? <app-rate-star formControlName="rating" [max]="5" required label="Overall rating" /></label>
      <p *ngIf="form.controls.rating.touched && form.controls.rating.errors?.['required']" role="alert">Please pick a rating.</p>
      <p><input formControlName="comment" placeholder="Comment" /></p>
      <button type="submit" [disabled]="form.invalid">Submit</button>
      <button type="button" (click)="form.patchValue({ rating: 4 })">patchValue(4)</button>
      <button type="button" (click)="form.patchValue({ rating: 9 })">patchValue(9) (invalid)</button>
      <button type="button" (click)="form.reset()">reset</button>
      <button type="button" (click)="toggle()">{{ form.disabled ? 'enable' : 'disable' }}</button>
    </form>
    <pre>value: {{ form.getRawValue() | json }}
status: {{ form.status }}  rating errors: {{ form.controls.rating.errors | json }}
submitted: {{ submitted | json }}</pre>
  `,
})
export class AppComponent {
  form = new FormGroup({ rating: new FormControl<number | null>(null), comment: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }) })
  submitted: unknown = null
  toggle(): void { this.form.disabled ? this.form.enable() : this.form.disable() }
}
