import { Component, inject, signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { minOptions } from './validators';

export type QuestionType = 'text' | 'number' | 'choice';

export type QuestionGroup = FormGroup<{
  questionText: FormControl<string>;
  type: FormControl<QuestionType>;
  options: FormArray<FormControl<string>>;
}>;

export interface SurveyQuestion {
  questionText: string;
  type: QuestionType;
  options?: string[];
}

export interface SurveyPayload {
  title: string;
  questions: SurveyQuestion[];
}

export const MIN_CHOICE_OPTIONS = 2;

@Component({
  selector: 'app-survey-builder',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="surveyForm" (ngSubmit)="submit()">
      <h1>Survey builder</h1>
      <label>Title <input formControlName="title" /></label>
      @if (showError(surveyForm.controls.title)) {
        <span class="error">Title is required</span>
      }

      <div class="toolbar">
        <button type="button" (click)="addQuestion('text')">+ Text</button>
        <button type="button" (click)="addQuestion('number')">+ Number</button>
        <button type="button" (click)="addQuestion('choice')">+ Multiple choice</button>
      </div>

      <div formArrayName="questions">
        @for (q of questions.controls; track q; let i = $index) {
          <fieldset [formGroupName]="i" class="question">
            <legend>Q{{ i + 1 }} ({{ q.controls.type.value }})</legend>
            <input formControlName="questionText" placeholder="Question text" />
            @if (showError(q.controls.questionText)) {
              <span class="error">Question text is required</span>
            }

            @if (q.controls.type.value === 'choice') {
              <div formArrayName="options">
                @for (opt of q.controls.options.controls; track opt; let j = $index) {
                  <div>
                    <input [formControlName]="j" placeholder="Option {{ j + 1 }}" />
                    <button type="button" (click)="removeOption(i, j)">x</button>
                  </div>
                }
              </div>
              @if (q.controls.options.errors?.['minOptions'] && (submitted() || q.controls.options.touched)) {
                <span class="error">Add at least {{ minChoiceOptions }} options</span>
              }
              <button type="button" (click)="addOption(i)">+ Option</button>
            }

            <div class="actions">
              <button type="button" (click)="moveQuestion(i, -1)" [disabled]="i === 0">Up</button>
              <button type="button" (click)="moveQuestion(i, 1)" [disabled]="i === questions.length - 1">Down</button>
              <button type="button" (click)="removeQuestion(i)">Remove</button>
            </div>
          </fieldset>
        }
      </div>

      @if (questions.length === 0 && submitted()) {
        <span class="error">Add at least one question</span>
      }

      <button type="submit">Save survey</button>
      @if (saved()) {
        <p class="ok" role="status">Survey saved!</p>
      }
    </form>
  `,
  styles: [
    '.error { color: #b00020; display: block; } .ok { color: #1b7f3b; }',
    '.question { margin: 12px 0; } .toolbar, .actions { margin: 8px 0; }',
  ],
})
export class SurveyBuilderComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  readonly minChoiceOptions = MIN_CHOICE_OPTIONS;

  readonly surveyForm = this.fb.group({
    title: ['', Validators.required],
    questions: this.fb.array<QuestionGroup>([]),
  });

  readonly saved = signal(false);
  readonly submitted = signal(false);

  get questions(): FormArray<QuestionGroup> {
    return this.surveyForm.controls.questions;
  }

  addQuestion(type: QuestionType): void {
    const options = this.fb.array<FormControl<string>>(
      [],
      type === 'choice' ? [minOptions(MIN_CHOICE_OPTIONS)] : [],
    );
    if (type === 'choice') {
      options.push(this.newOption());
      options.push(this.newOption());
    }
    this.questions.push(
      this.fb.group({
        questionText: ['', Validators.required],
        type: this.fb.control<QuestionType>(type),
        options,
      }),
    );
    this.saved.set(false);
  }

  removeQuestion(index: number): void {
    this.questions.removeAt(index);
    this.saved.set(false);
  }

  /** Swap with a neighbour via setControl so the FormArray stays in charge of its own state. */
  moveQuestion(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.questions.length) {
      return;
    }
    const a = this.questions.at(index);
    const b = this.questions.at(target);
    this.questions.setControl(index, b);
    this.questions.setControl(target, a);
    this.saved.set(false);
  }

  addOption(questionIndex: number): void {
    this.questions.at(questionIndex).controls.options.push(this.newOption());
  }

  removeOption(questionIndex: number, optionIndex: number): void {
    this.questions.at(questionIndex).controls.options.removeAt(optionIndex);
  }

  showError(control: FormControl<string>): boolean {
    return control.invalid && (control.touched || this.submitted());
  }

  submit(): SurveyPayload | null {
    this.submitted.set(true);
    this.surveyForm.markAllAsTouched();
    if (this.surveyForm.invalid || this.questions.length === 0) {
      this.saved.set(false);
      return null;
    }
    const payload = this.toPayload();
    console.log('Survey submitted', payload);
    this.saved.set(true);
    return payload;
  }

  toPayload(): SurveyPayload {
    const value = this.surveyForm.getRawValue();
    return {
      title: value.title.trim(),
      questions: value.questions.map((q) => ({
        questionText: q.questionText.trim(),
        type: q.type,
        ...(q.type === 'choice' ? { options: q.options.map((o) => o.trim()).filter(Boolean) } : {}),
      })),
    };
  }

  private newOption(): FormControl<string> {
    return this.fb.control('');
  }
}
