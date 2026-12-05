import { AbstractControl, FormArray, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * A rule spanning several controls (the whole options array), which built-in
 * single-value validators cannot express. Attached to the FormArray itself.
 * Empty/whitespace-only options do not count toward the minimum.
 */
export function minOptions(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    if (!(control instanceof FormArray)) {
      return null;
    }
    const filled = control.controls.filter((c) => String(c.value ?? '').trim() !== '').length;
    return filled >= min ? null : { minOptions: { required: min, actual: filled } };
  };
}
