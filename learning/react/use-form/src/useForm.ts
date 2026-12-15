import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type Values = Record<string, string>
export type SyncRule<V extends Values> = (value: string, values: V) => string | null
/** Resolve to an error message or null. `signal` aborts when a newer check supersedes this one. */
export type AsyncRule = (value: string, signal: AbortSignal) => Promise<string | null>

export interface UseFormOptions<V extends Values> {
  initialValues: V
  rules?: { [K in keyof V]?: SyncRule<V> }
  asyncRules?: { [K in keyof V]?: AsyncRule }
  debounceMs?: number
}

const key = (k: PropertyKey) => k as string

export function useForm<V extends Values>({ initialValues, rules = {}, asyncRules = {}, debounceMs = 400 }: UseFormOptions<V>) {
  const [values, setValues] = useState<V>(initialValues)
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({})
  const [asyncErrors, setAsyncErrors] = useState<Partial<Record<keyof V, string | null>>>({})
  const [validating, setValidating] = useState<Partial<Record<keyof V, boolean>>>({})

  // Mutable, non-rendering bookkeeping per field: a ref because handlers must read/clear the
  // CURRENT timer/id synchronously, and writing them must not trigger a re-render.
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const requestIds = useRef<Record<string, number>>({})
  const controllers = useRef<Record<string, AbortController>>({})
  const mounted = useRef(true)

  const rulesRef = useRef(rules); rulesRef.current = rules
  const asyncRef = useRef(asyncRules); asyncRef.current = asyncRules
  const valuesRef = useRef(values); valuesRef.current = values

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      Object.values(timers.current).forEach(clearTimeout)
      Object.values(controllers.current).forEach((c) => c.abort())
    }
  }, [])

  // Sync errors are DERIVED from values, never stored, so they can't go stale.
  const syncErrors = useMemo(() => {
    const out: Partial<Record<keyof V, string>> = {}
    for (const name of Object.keys(values) as (keyof V)[]) {
      const msg = rules[name]?.(values[name], values) ?? null
      if (msg) out[name] = msg
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values])

  const cancelAsync = (name: string) => {
    clearTimeout(timers.current[name])
    controllers.current[name]?.abort()
    requestIds.current[name] = (requestIds.current[name] ?? 0) + 1   // invalidates any in-flight response
  }

  const scheduleAsync = useCallback((name: keyof V, next: V) => {
    const n = key(name)
    cancelAsync(n)
    setAsyncErrors((e) => ({ ...e, [name]: null }))
    const rule = asyncRef.current[name]
    const syncMsg = rulesRef.current[name]?.(next[name], next)
    if (!rule || syncMsg) { setValidating((v) => ({ ...v, [name]: false })); return }   // don't hit the API for input we already know is bad
    setValidating((v) => ({ ...v, [name]: true }))
    const id = requestIds.current[n]
    timers.current[n] = setTimeout(async () => {
      const ctrl = new AbortController()
      controllers.current[n] = ctrl
      let msg: string | null
      try { msg = await rule(next[name], ctrl.signal) }
      catch { msg = ctrl.signal.aborted ? null : 'Could not verify, please try again' }
      if (!mounted.current || requestIds.current[n] !== id) return   // stale: a newer keystroke owns the state
      setAsyncErrors((e) => ({ ...e, [name]: msg }))
      setValidating((v) => ({ ...v, [name]: false }))
    }, debounceMs)
  }, [debounceMs])

  const handleChange = useCallback((name: keyof V, value: string) => {
    const next = { ...valuesRef.current, [name]: value }
    valuesRef.current = next
    setValues(next)
    scheduleAsync(name, next)
  }, [scheduleAsync])

  const handleBlur = useCallback((name: keyof V) => setTouched((t) => ({ ...t, [name]: true })), [])

  const dirty = useMemo(() => {
    const out: Partial<Record<keyof V, boolean>> = {}
    for (const name of Object.keys(values) as (keyof V)[]) out[name] = values[name] !== initialValues[name]
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values])

  const errors = useMemo(() => {
    const out: Partial<Record<keyof V, string>> = { ...syncErrors }
    for (const name of Object.keys(asyncErrors) as (keyof V)[]) if (!out[name] && asyncErrors[name]) out[name] = asyncErrors[name]!
    return out
  }, [syncErrors, asyncErrors])

  const isChecking = Object.values(validating).some(Boolean)
  const isValid = Object.keys(errors).length === 0 && !isChecking

  /** Error to DISPLAY: hidden until the field has been touched, so a fresh form isn't red. */
  const visibleError = (name: keyof V): string | undefined => (touched[name] ? errors[name] : undefined)

  const handleSubmit = (onSubmit: (values: V) => void) => (e?: { preventDefault(): void }) => {
    e?.preventDefault()
    setTouched(Object.fromEntries(Object.keys(values).map((k) => [k, true])) as Record<keyof V, boolean>)
    if (isValid) onSubmit(valuesRef.current)
  }

  const reset = useCallback(() => {
    Object.keys(timers.current).forEach(cancelAsync)
    setValues(initialValues); valuesRef.current = initialValues
    setTouched({}); setAsyncErrors({}); setValidating({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    values, errors, touched, dirty, validating, isValid, isChecking,
    isDirty: Object.values(dirty).some(Boolean),
    visibleError, handleChange, handleBlur, handleSubmit, reset,
  }
}
