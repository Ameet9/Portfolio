export interface WizardData {
  fullName: string
  email: string
  yearsExperience: number | null
  currentRole: string
  summary: string
}

export const EMPTY: WizardData = { fullName: '', email: '', yearsExperience: null, currentRole: '', summary: '' }
export const STEPS = [1, 2, 3] as const
export type StepNo = (typeof STEPS)[number]

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Pure validation, shared by the forms' UX and by the route guards (guards must not trust the UI). */
export function personalErrors(d: WizardData): string[] {
  const e: string[] = []
  if (d.fullName.trim().length < 2) e.push('Full name is required (2+ characters).')
  if (d.fullName.length > 100) e.push('Full name is too long.')
  if (!EMAIL.test(d.email) || d.email.length > 254) e.push('A valid email is required.')
  return e
}

export function experienceErrors(d: WizardData): string[] {
  const e: string[] = []
  if (d.yearsExperience === null || !Number.isInteger(d.yearsExperience) || d.yearsExperience < 0 || d.yearsExperience > 60) e.push('Years of experience must be a whole number from 0 to 60.')
  if (d.currentRole.trim().length < 2) e.push('Current role is required.')
  if (d.summary.length > 1000) e.push('Summary is too long (max 1000).')
  return e
}

export function stepErrors(step: StepNo, d: WizardData): string[] {
  return step === 1 ? personalErrors(d) : step === 2 ? experienceErrors(d) : []
}

/** Parse untrusted JSON (localStorage can be edited by the user or another script). Unknown/mistyped fields fall back to defaults. */
export function sanitize(raw: unknown): WizardData {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const years = typeof o['yearsExperience'] === 'number' && Number.isFinite(o['yearsExperience']) ? (o['yearsExperience'] as number) : null
  return { fullName: str(o['fullName'], 200), email: str(o['email'], 300), yearsExperience: years, currentRole: str(o['currentRole'], 200), summary: str(o['summary'], 2000) }
}
