import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { transition, validEvents, validateConfig, useStateMachine, type MachineConfig } from './lib/machine'
import { SubmitFlow, submitMachine, type Api } from './components/SubmitFlow'

afterEach(cleanup)

describe('transition (pure)', () => {
  it('follows every edge in the table', () => {
    expect(transition(submitMachine, 'idle', 'SUBMIT')).toBe('submitting')
    expect(transition(submitMachine, 'submitting', 'RESOLVE')).toBe('success')
    expect(transition(submitMachine, 'submitting', 'REJECT')).toBe('error')
    expect(transition(submitMachine, 'error', 'RETRY')).toBe('submitting')
    expect(transition(submitMachine, 'error', 'RESET')).toBe('idle')
    expect(transition(submitMachine, 'success', 'RESET')).toBe('idle')
  })
  it('ignores events that are not allowed in the current state (the guard)', () => {
    expect(transition(submitMachine, 'idle', 'RESOLVE')).toBe('idle')
    expect(transition(submitMachine, 'success', 'SUBMIT')).toBe('success')
    expect(transition(submitMachine, 'submitting', 'SUBMIT')).toBe('submitting')   // double-click while in flight
  })
  it('ignores unknown events and inherited property names', () => {
    expect(transition(submitMachine, 'idle', 'NOPE' as never)).toBe('idle')
    expect(transition(submitMachine, 'idle', 'toString' as never)).toBe('idle')
    expect(transition(submitMachine, 'idle', 'constructor' as never)).toBe('idle')
  })
  it('exhaustive: every (state,event) pair either follows the table or stays put', () => {
    const states = Object.keys(submitMachine) as (keyof typeof submitMachine)[]
    const events = ['SUBMIT', 'RESOLVE', 'REJECT', 'RESET', 'RETRY'] as const
    for (const s of states) for (const e of events) {
      const want = (submitMachine[s].on as Record<string, string> | undefined)?.[e] ?? s
      expect(transition(submitMachine, s, e)).toBe(want)
    }
  })
  it('lists valid events per state', () => {
    expect(validEvents(submitMachine, 'idle')).toEqual(['SUBMIT'])
    expect(validEvents(submitMachine, 'error').sort()).toEqual(['RESET', 'RETRY'])
  })
})

describe('validateConfig', () => {
  it('rejects an unknown initial state', () => {
    expect(() => validateConfig(submitMachine, 'bogus' as never)).toThrow(/initial state/)
  })
  it('rejects edges to undefined states (typo protection)', () => {
    const bad = { a: { on: { GO: 'b' } } } as unknown as MachineConfig<'a', 'GO'>
    expect(() => validateConfig(bad, 'a')).toThrow(/unknown state "b"/)
  })
  it('accepts the real machine', () => {
    expect(() => validateConfig(submitMachine, 'idle')).not.toThrow()
  })
})

describe('useStateMachine', () => {
  it('starts in the initial state and moves on valid events', () => {
    const { result } = renderHook(() => useStateMachine(submitMachine, 'idle'))
    expect(result.current.state).toBe('idle')
    act(() => result.current.send('SUBMIT'))
    expect(result.current.state).toBe('submitting')
  })
  it('a rejected event leaves state unchanged and does not re-run effects', () => {
    // React may call the component function once more for a no-op reducer result, but it bails out before effects; that is what matters.
    const enter = vi.fn()
    const { result } = renderHook(() => useStateMachine(submitMachine, 'idle', { onEnter: { idle: enter } }))
    expect(enter).toHaveBeenCalledTimes(1)
    act(() => result.current.send('RESOLVE'))
    expect(result.current.state).toBe('idle')
    expect(enter).toHaveBeenCalledTimes(1)
  })
  it('send is referentially stable', () => {
    const { result, rerender } = renderHook(() => useStateMachine(submitMachine, 'idle'))
    const first = result.current.send
    act(() => result.current.send('SUBMIT'))
    rerender()
    expect(result.current.send).toBe(first)
  })
  it('can() reflects the current state', () => {
    const { result } = renderHook(() => useStateMachine(submitMachine, 'idle'))
    expect(result.current.can('SUBMIT')).toBe(true)
    expect(result.current.can('RESOLVE')).toBe(false)
    act(() => result.current.send('SUBMIT'))
    expect(result.current.can('SUBMIT')).toBe(false)
    expect(result.current.can('RESOLVE')).toBe(true)
  })
  it('throws at mount for a broken config', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const bad = { a: { on: { GO: 'zzz' } } } as unknown as MachineConfig<'a', 'GO'>
    expect(() => renderHook(() => useStateMachine(bad, 'a'))).toThrow(/unknown state/)
    spy.mockRestore()
  })
  it('runs the entry effect once per entry and its cleanup on exit', () => {
    const log: string[] = []
    const cfg: MachineConfig<'a' | 'b', 'GO' | 'BACK'> = { a: { on: { GO: 'b' } }, b: { on: { BACK: 'a' } } }
    const { result } = renderHook(() => useStateMachine(cfg, 'a', {
      onEnter: { b: () => { log.push('enter b'); return () => log.push('leave b') } },
    }))
    expect(log).toEqual([])
    act(() => result.current.send('GO'))
    expect(log).toEqual(['enter b'])
    act(() => result.current.send('GO'))                      // rejected: must NOT re-enter
    expect(log).toEqual(['enter b'])
    act(() => result.current.send('BACK'))
    expect(log).toEqual(['enter b', 'leave b'])
  })
  it('entry effect can send events (self-driving machine) and cleanup runs on unmount', () => {
    const cleanup1 = vi.fn()
    const cfg: MachineConfig<'a' | 'b' | 'c', 'GO' | 'NEXT'> = { a: { on: { GO: 'b' } }, b: { on: { NEXT: 'c' } }, c: {} }
    const { result, unmount } = renderHook(() => useStateMachine(cfg, 'a', {
      onEnter: { b: (send) => { send('NEXT') }, c: () => cleanup1 },
    }))
    act(() => result.current.send('GO'))
    expect(result.current.state).toBe('c')
    unmount()
    expect(cleanup1).toHaveBeenCalledTimes(1)
  })
})

function controllable() {
  const calls: { resolve: () => void; reject: () => void; signal: AbortSignal }[] = []
  const api: Api = (signal) => new Promise<void>((resolve, reject) => { calls.push({ resolve, reject: () => reject(new Error('x')), signal }) })
  return { api, calls }
}

describe('SubmitFlow', () => {
  it('idle -> submitting -> success', async () => {
    const { api, calls } = controllable()
    render(<SubmitFlow api={api} />)
    fireEvent.click(screen.getByText('Submit'))
    expect(screen.getByRole('status').textContent).toMatch(/Submitting/)
    expect(calls).toHaveLength(1)
    await act(async () => calls[0].resolve())
    await waitFor(() => expect(screen.getByTestId('state').textContent).toContain('success'))
  })
  it('error -> retry -> success, calling the API again', async () => {
    const { api, calls } = controllable()
    render(<SubmitFlow api={api} />)
    fireEvent.click(screen.getByText('Submit'))
    await act(async () => calls[0].reject())
    expect(screen.getByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByText('Retry'))
    expect(calls).toHaveLength(2)
    await act(async () => calls[1].resolve())
    await waitFor(() => expect(screen.getByTestId('state').textContent).toContain('success'))
  })
  it('the submit button is gone while submitting, so there is no double submit', () => {
    const { api, calls } = controllable()
    render(<SubmitFlow api={api} />)
    fireEvent.click(screen.getByText('Submit'))
    expect(screen.queryByText('Submit')).toBeNull()
    expect(calls).toHaveLength(1)
  })
  it('unmounting while in flight aborts the call', () => {
    const { api, calls } = controllable()
    const { unmount } = render(<SubmitFlow api={api} />)
    fireEvent.click(screen.getByText('Submit'))
    unmount()
    expect(calls[0].signal.aborted).toBe(true)
  })
  it('a late resolve after abort does not change state (no setState after unmount)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { api, calls } = controllable()
    const { unmount } = render(<SubmitFlow api={api} />)
    fireEvent.click(screen.getByText('Submit'))
    unmount()
    await act(async () => calls[0].resolve())
    expect(err).not.toHaveBeenCalled()
    err.mockRestore()
  })
  it('debug panel shows only the currently valid events', async () => {
    const { api, calls } = controllable()
    render(<SubmitFlow api={api} />)
    expect(screen.getByTestId('debug').textContent).toContain('SUBMIT')
    fireEvent.click(screen.getByText('Submit'))
    expect(screen.getByTestId('debug').textContent).toMatch(/RESOLVE, REJECT/)
    await act(async () => calls[0].reject())
    expect(screen.getByTestId('debug').textContent).toMatch(/RETRY/)
  })
  it('re-entering the SAME state (error -> submitting twice) re-runs the entry effect', async () => {
    const { api, calls } = controllable()
    render(<SubmitFlow api={api} />)
    fireEvent.click(screen.getByText('Submit'))
    await act(async () => calls[0].reject())
    fireEvent.click(screen.getByText('Retry'))
    await act(async () => calls[1].reject())
    fireEvent.click(screen.getByText('Retry'))
    expect(calls).toHaveLength(3)
  })
})
