import { checkUsername } from './fakeApi'
import { useForm } from './useForm'

const initial = { name: '', email: '', username: '' }

export function SignupForm({ onDone }: { onDone?: (v: typeof initial) => void }) {
  const f = useForm({
    initialValues: initial,
    rules: {
      name: (v) => (v.trim() ? null : 'Name is required'),
      email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Enter a valid email'),
      username: (v) => (/^[a-zA-Z0-9_]{3,20}$/.test(v) ? null : '3-20 letters, numbers or underscores'),
    },
    asyncRules: { username: checkUsername },
  })

  const field = (name: keyof typeof initial, label: string, type = 'text') => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input id={name} type={type} value={f.values[name]} aria-invalid={!!f.visibleError(name)}
        aria-describedby={`${name}-msg`}
        onChange={(e) => f.handleChange(name, e.target.value)} onBlur={() => f.handleBlur(name)} />
      <div id={`${name}-msg`} role="status" className="msg">
        {f.validating[name] ? 'Checking availability...' : f.visibleError(name) ?? ''}
      </div>
    </div>
  )

  return (
    <form noValidate onSubmit={f.handleSubmit((v) => onDone?.(v))}>
      {field('name', 'Name')}
      {field('email', 'Email', 'email')}
      {field('username', 'Username')}
      <button type="submit" disabled={f.isChecking}>Sign up</button>
      <button type="button" onClick={f.reset} disabled={!f.isDirty}>Reset</button>
      {f.isDirty && <p className="unsaved">Unsaved changes</p>}
    </form>
  )
}
