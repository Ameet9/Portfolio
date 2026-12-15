import { act, renderHook, render, screen, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignupForm } from './SignupForm'
import { useForm, AsyncRule } from './useForm'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const setup = (asyncRule?: AsyncRule, extra = {}) =>
  renderHook(() => useForm({
    initialValues: { email: '', username: '' },
    rules: { email: (v) => (v.includes('@') ? null : 'Invalid email'), username: (v) => (v.length >= 2 ? null : 'Too short') },
    asyncRules: asyncRule ? { username: asyncRule } : {},
    debounceMs: 400,
    ...extra,
  }))

describe('sync validation, touched, dirty', () => {
  it('starts clean: errors exist but nothing is visible until touched', () => {
    const { result } = setup()
    expect(result.current.errors.email).toBe('Invalid email')
    expect(result.current.visibleError('email')).toBeUndefined()
    act(() => result.current.handleBlur('email'))
    expect(result.current.visibleError('email')).toBe('Invalid email')
  })

  it('validates the changed field as the user types and tracks dirty vs initial', () => {
    const { result } = setup()
    act(() => result.current.handleChange('email', 'a@b'))
    expect(result.current.errors.email).toBeUndefined()
    expect(result.current.dirty.email).toBe(true)
    expect(result.current.isDirty).toBe(true)
    act(() => result.current.handleChange('email', ''))
    expect(result.current.dirty.email).toBe(false)      // back to initial = not dirty
  })

  it('submit touches every field and only calls onSubmit when valid', () => {
    const { result } = setup()
    const onSubmit = vi.fn()
    act(() => result.current.handleSubmit(onSubmit)())
    expect(onSubmit).not.toHaveBeenCalled()
    expect(result.current.touched).toEqual({ email: true, username: true })
    act(() => { result.current.handleChange('email', 'a@b'); result.current.handleChange('username', 'bob') })
    act(() => result.current.handleSubmit(onSubmit)({ preventDefault() {} }))
    expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b', username: 'bob' })
  })

  it('reset restores initial state', () => {
    const { result } = setup()
    act(() => { result.current.handleChange('email', 'x'); result.current.handleBlur('email') })
    act(() => result.current.reset())
    expect(result.current.values).toEqual({ email: '', username: '' })
    expect(result.current.touched).toEqual({})
    expect(result.current.isDirty).toBe(false)
  })
})

describe('async validation + debounce', () => {
  it('debounces: rapid typing triggers exactly one call after the pause, with the final value', async () => {
    const rule = vi.fn().mockResolvedValue(null)
    const { result } = setup(rule)
    for (const v of ['bo', 'bob', 'bobb']) { act(() => result.current.handleChange('username', v)); await act(() => vi.advanceTimersByTimeAsync(100)) }
    expect(rule).not.toHaveBeenCalled()
    expect(result.current.validating.username).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(400))
    expect(rule).toHaveBeenCalledTimes(1)
    expect(rule.mock.calls[0][0]).toBe('bobb')
    expect(result.current.validating.username).toBe(false)
  })

  it('shows the async error and blocks isValid while checking', async () => {
    const { result } = setup(async (v) => (v === 'alex' ? 'Username is taken' : null))
    act(() => result.current.handleChange('email', 'a@b'))
    act(() => result.current.handleChange('username', 'alex'))
    expect(result.current.isValid).toBe(false)           // still checking
    await act(() => vi.advanceTimersByTimeAsync(400))
    expect(result.current.errors.username).toBe('Username is taken')
    expect(result.current.isValid).toBe(false)
    act(() => result.current.handleChange('username', 'alexa'))
    expect(result.current.errors.username).toBeUndefined()   // stale async error cleared at once
  })

  it('does not call the API for input that already fails sync rules', async () => {
    const rule = vi.fn().mockResolvedValue(null)
    const { result } = setup(rule)
    act(() => result.current.handleChange('username', 'a'))   // "Too short"
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(rule).not.toHaveBeenCalled()
    expect(result.current.validating.username).toBe(false)
  })

  it('RACE: an older slow response arriving last is discarded', async () => {
    // "al" takes 1000 ms and says taken; "alex" takes 100 ms and is fine.
    const rule: AsyncRule = (v) => new Promise((res) => setTimeout(() => res(v === 'al' ? 'stale error for al' : null), v === 'al' ? 1000 : 100))
    const { result } = setup(rule)
    act(() => result.current.handleChange('username', 'al'))
    await act(() => vi.advanceTimersByTimeAsync(400))          // "al" request now in flight
    act(() => result.current.handleChange('username', 'alex'))
    await act(() => vi.advanceTimersByTimeAsync(400 + 100))    // "alex" answered
    await act(() => vi.advanceTimersByTimeAsync(2000))         // "al" finally resolves
    expect(result.current.errors.username).toBeUndefined()
    expect(result.current.validating.username).toBe(false)
  })

  it('aborts the superseded request via AbortSignal', async () => {
    const signals: AbortSignal[] = []
    const rule: AsyncRule = (_v, signal) => { signals.push(signal); return new Promise(() => {}) }
    const { result } = setup(rule)
    act(() => result.current.handleChange('username', 'bob'))
    await act(() => vi.advanceTimersByTimeAsync(400))
    act(() => result.current.handleChange('username', 'bobby'))
    expect(signals[0].aborted).toBe(true)
  })

  it('a failing check surfaces a retry message instead of hanging', async () => {
    const { result } = setup(async () => { throw new Error('network') })
    act(() => result.current.handleChange('username', 'bob'))
    await act(() => vi.advanceTimersByTimeAsync(400))
    expect(result.current.errors.username).toMatch(/try again/)
    expect(result.current.validating.username).toBe(false)
  })

  it('unmount cancels pending timers (no call, no state update after unmount)', async () => {
    const rule = vi.fn().mockResolvedValue(null)
    const { result, unmount } = setup(rule)
    act(() => result.current.handleChange('username', 'bob'))
    unmount()
    await vi.advanceTimersByTimeAsync(1000)
    expect(rule).not.toHaveBeenCalled()
  })
})

describe('SignupForm', () => {
  it('shows no errors on load, shows them after blur, and a checking message while typing', async () => {
    render(<SignupForm />)
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('false')
    fireEvent.blur(screen.getByLabelText('Email'))
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alex' } })
    expect(screen.getByText('Checking availability...')).toBeTruthy()
    await act(() => vi.advanceTimersByTimeAsync(2000))
    fireEvent.blur(screen.getByLabelText('Username'))
    expect(screen.getByText('Username is taken')).toBeTruthy()
  })
})
