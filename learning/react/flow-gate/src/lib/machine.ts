import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'

/** The machine as plain DATA: { stateName: { on: { EVENT: 'nextState' } } } */
export type MachineConfig<S extends string, E extends string> = Record<S, { on?: Partial<Record<E, S>> }>
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** Throws if the config references a state that does not exist, so typos fail at startup, not in production. */
export function validateConfig<S extends string, E extends string>(config: MachineConfig<S, E>, initial: S): void {
  if (!has(config, initial)) throw new Error(`initial state "${initial}" is not defined`)
  for (const [state, def] of Object.entries(config) as [string, { on?: Record<string, string> }][]) {
    for (const [event, target] of Object.entries(def.on ?? {})) {
      if (!has(config, target)) throw new Error(`state "${state}" on "${event}" targets unknown state "${target}"`)
    }
  }
}

/** Pure transition: unknown or not-allowed events return the SAME state (that is the guard). */
export function transition<S extends string, E extends string>(config: MachineConfig<S, E>, state: S, event: E): S {
  const edges = config[state]?.on
  if (!edges || !has(edges, event)) return state
  return (edges as Record<string, S>)[event]
}

export function validEvents<S extends string, E extends string>(config: MachineConfig<S, E>, state: S): E[] {
  return Object.keys(config[state]?.on ?? {}) as E[]
}

export interface Options<S extends string, E extends string> {
  /** Runs when a state is ENTERED. May return a cleanup, called when the state is left or the component unmounts. `send` is stable. */
  onEnter?: Partial<Record<S, (send: (e: E) => void) => void | (() => void)>>
}

export function useStateMachine<S extends string, E extends string>(config: MachineConfig<S, E>, initial: S, options: Options<S, E> = {}) {
  useMemo(() => validateConfig(config, initial), [config, initial])
  const [state, dispatch] = useReducer((s: S, e: E) => transition(config, s, e), initial)
  const send = useCallback((e: E) => dispatch(e), [])
  const opts = useRef(options)
  opts.current = options
  // Effect keyed on state: a rejected event returns the same state, so nothing re-runs. error -> submitting -> error -> submitting
  // still re-enters because the state changes in between.
  useEffect(() => {
    const fn = opts.current.onEnter?.[state]
    return fn ? fn(send) : undefined
  }, [state, send])
  return { state, send, can: (e: E) => validEvents(config, state).includes(e), events: validEvents(config, state) }
}
