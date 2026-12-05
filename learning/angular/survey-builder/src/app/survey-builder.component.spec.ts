import { TestBed } from '@angular/core/testing';
import { FormArray, FormControl } from '@angular/forms';
import { SurveyBuilderComponent } from './survey-builder.component';
import { minOptions } from './validators';

describe('SurveyBuilderComponent', () => {
  let cmp: SurveyBuilderComponent;

  beforeEach(() => {
    cmp = TestBed.createComponent(SurveyBuilderComponent).componentInstance;
  });

  const texts = () => cmp.questions.controls.map((q) => q.controls.questionText.value);
  const fill = (...values: string[]) => values.forEach((v, i) => cmp.questions.at(i).controls.questionText.setValue(v));

  it('starts empty and invalid until a title is set', () => {
    expect(cmp.questions.length).toBe(0);
    expect(cmp.surveyForm.valid).toBeFalse();
  });

  it('addQuestion pushes a group; only choice questions get 2 starting options', () => {
    cmp.addQuestion('text');
    cmp.addQuestion('choice');
    expect(cmp.questions.length).toBe(2);
    expect(cmp.questions.at(0).controls.options.length).toBe(0);
    expect(cmp.questions.at(1).controls.options.length).toBe(2);
  });

  it('choice question is invalid until it has 2 non-empty options', () => {
    cmp.addQuestion('choice');
    const options = cmp.questions.at(0).controls.options;
    expect(options.errors).toEqual({ minOptions: { required: 2, actual: 0 } });
    options.at(0).setValue('Yes');
    expect(options.valid).toBeFalse();
    options.at(1).setValue('No');
    expect(options.valid).toBeTrue();
    cmp.removeOption(0, 1);
    expect(options.hasError('minOptions')).toBeTrue();
  });

  it('text questions are never blocked by the options rule', () => {
    cmp.addQuestion('text');
    expect(cmp.questions.at(0).controls.options.valid).toBeTrue();
  });

  it('moveQuestion swaps neighbours and ignores out-of-range moves', () => {
    ['text', 'number', 'text'].forEach((t) => cmp.addQuestion(t as 'text'));
    fill('A', 'B', 'C');
    cmp.moveQuestion(0, 1);
    expect(texts()).toEqual(['B', 'A', 'C']);
    cmp.moveQuestion(0, -1);
    cmp.moveQuestion(2, 1);
    expect(texts()).toEqual(['B', 'A', 'C']);
  });

  it('moveQuestion keeps validity in sync with the array', () => {
    cmp.addQuestion('text');
    cmp.addQuestion('text');
    fill('A', '');
    expect(cmp.questions.valid).toBeFalse();
    cmp.moveQuestion(1, -1);
    expect(texts()).toEqual(['', 'A']);
    expect(cmp.questions.valid).toBeFalse();
    fill('X');
    expect(cmp.questions.valid).toBeTrue();
  });

  it('removeQuestion removes the right one', () => {
    ['text', 'text'].forEach((t) => cmp.addQuestion(t as 'text'));
    fill('A', 'B');
    cmp.removeQuestion(0);
    expect(texts()).toEqual(['B']);
  });

  it('submit rejects empty survey, missing title and invalid choice options', () => {
    expect(cmp.submit()).toBeNull();
    cmp.surveyForm.controls.title.setValue('Feedback');
    expect(cmp.submit()).toBeNull(); // no questions
    cmp.addQuestion('choice');
    fill('Pick one');
    expect(cmp.submit()).toBeNull(); // empty options
    expect(cmp.saved()).toBeFalse();
  });

  it('submit returns a clean payload for a valid survey', () => {
    cmp.surveyForm.controls.title.setValue(' Feedback ');
    cmp.addQuestion('text');
    cmp.addQuestion('choice');
    fill('Name?', 'Color?');
    const opts = cmp.questions.at(1).controls.options;
    opts.at(0).setValue('Red');
    opts.at(1).setValue('Blue');
    cmp.addOption(1);
    expect(cmp.submit()).toEqual({
      title: 'Feedback',
      questions: [
        { questionText: 'Name?', type: 'text' },
        { questionText: 'Color?', type: 'choice', options: ['Red', 'Blue'] },
      ],
    });
    expect(cmp.saved()).toBeTrue();
  });
});

describe('minOptions validator', () => {
  it('ignores non-array controls', () => {
    expect(minOptions(2)(new FormControl(''))).toBeNull();
  });
  it('counts only non-blank entries', () => {
    const arr = new FormArray([new FormControl('a'), new FormControl('  ')]);
    expect(minOptions(2)(arr)).toEqual({ minOptions: { required: 2, actual: 1 } });
  });
});
