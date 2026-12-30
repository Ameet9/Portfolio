import { useStateMachine, type MachineConfig } from '../lib/machine'

export type S = 'idle' | 'submitting' | 'success' | 'error'
export type E = 'SUBMIT' | 'RESOLVE' | 'REJECT' | 'RESET' | 'RETRY'
export const submitMachine: MachineConfig<S, E> = {
  idle: { on: { SUBMIT: 'submitting' } },
  submitting: { on: { RESOLVE: 'success', REJECT: 'error' } },
  success: { on: { RESET: 'idle' } },
  error: { on: { RETRY: 'submitting', RESET: 'idle' } },
}

export type Api = (signal: AbortSignal) => Promise<void>

export function SubmitFlow({ api }: { api: Api }) {
  const { state, send, events } = useStateMachine(submitMachine, 'idle', {
    onEnter: {
      submitting: (send) => {
        const ctl = new AbortController()
        api(ctl.signal).then(() => { if (!ctl.signal.aborted) send('RESOLVE') }, () => { if (!ctl.signal.aborted) send('REJECT') })
        return () => ctl.abort()                          // leaving the state (or unmounting) cancels the in-flight call: no stale RESOLVE
      },
    },
  })
  return (
    <section>
      <p data-testid="state">state: <strong>{state}</strong></p>
      {state === 'idle' && <button onClick={() => send('SUBMIT')}>Submit</button>}
      {state === 'submitting' && <p role="status">Submitting… <span aria-hidden>⏳</span></p>}
      {state === 'success' && <p role="status">Saved ✔ <button onClick={() => send('RESET')}>Again</button></p>}
      {state === 'error' && <p role="alert">Failed. <button onClick={() => send('RETRY')}>Retry</button></p>}
      <aside data-testid="debug">valid events now: {events.join(', ') || '(none)'}</aside>
    </section>
  )
}
