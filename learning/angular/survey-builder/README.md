# Angular Survey Builder (Reactive Forms + nested FormArray)

Add text / number / multiple-choice questions at runtime, reorder or remove them, and submit. Standalone component, Angular 18, typed Reactive Forms.

## Run

```bash
npm install
npm start                                              # http://localhost:4200
npx ng test --watch=false --browsers=ChromeHeadless    # 11 tests
```

## Form tree

```
surveyForm (FormGroup)
 |- title (required)
 '- questions (FormArray<QuestionGroup>)
     '- question (FormGroup): questionText (required), type, options (FormArray<FormControl>)
                                                                  ^ minOptions(2) validator, choice only
```

- `minOptions(min)` (`validators.ts`) is attached to the options **FormArray**, because the rule spans several controls; blank options do not count.
- `moveQuestion` swaps neighbours through `FormArray.setControl`, and add/remove go through `push` / `removeAt`, so Angular keeps validity and `valueChanges` in sync.
- `toPayload()` trims text and only includes `options` for choice questions.
- Submit marks everything touched, shows errors, and blocks saving an empty survey.

## Differences from `dynamic-form`

That project builds a form from a JSON schema (fixed fields). This one lets the user change the form's structure at runtime (nested arrays, cross-control validation).

## Limitations

The submit handler only logs the payload (no backend). Reordering is by buttons, not drag-and-drop.

## Interview notes

- Template-driven vs reactive: reactive builds the model in TypeScript, so it is more testable and suits dynamic forms.
- Cross-field/array rules: validator on the parent group/array, not the child control.
- Mutating a FormArray's internal array bypasses its bookkeeping; use its API.
- Test without a DOM: instantiate the component, call `addQuestion()`, assert on the form tree.
