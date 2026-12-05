export interface WizardData {
  name: string
  email: string
  age: number | null
  plan: 'free' | 'pro' | ''
  newsletter: boolean
}

export type Errors = Partial<Record<keyof WizardData, string>>

export const defaultData = (): WizardData => ({
  name: '',
  email: '',
  age: null,
  plan: '',
  newsletter: false,
})

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Each step owns the rules for its own fields; add a step = add a function here. */
export const stepValidators: Array<(d: WizardData) => Errors> = [
  (d) => {
    const e: Errors = {}
    if (d.name.trim().length < 2) e.name = 'Name must be at least 2 characters'
    if (!EMAIL.test(d.email)) e.email = 'Enter a valid email'
    if (d.age === null || !Number.isInteger(d.age) || d.age < 18 || d.age > 120) {
      e.age = 'Age must be a whole number between 18 and 120'
    }
    return e
  },
  (d) => (d.plan === '' ? { plan: 'Choose a plan' } : {}),
  () => ({}), // review step has nothing of its own to validate
]

export const STEP_COUNT = stepValidators.length
export const STEP_TITLES = ['Personal info', 'Preferences', 'Review & submit']
