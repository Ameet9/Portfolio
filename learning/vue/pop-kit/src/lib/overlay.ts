import { markRaw, reactive, readonly, type Component } from 'vue'

export type ToastKind = 'success' | 'error' | 'info'

export interface ModalEntry {
  id: number
  component: Component
  props: Record<string, unknown>
}
export interface ToastEntry {
  id: number
  kind: ToastKind
  message: string
  duration: number // ms; 0 = stays until closed
}

export const MAX_TOASTS = 5
export const DEFAULT_TOAST_MS = 4000
const MAX_MESSAGE = 500

/**
 * Shared overlay state. A factory (not only a module singleton) so each test or each app gets its own.
 * Entries get a monotonically increasing id, so closing #2 can never be confused with #3 after re-render.
 */
export function createOverlay() {
  const state = reactive({ modals: [] as ModalEntry[], toasts: [] as ToastEntry[] })
  let nextId = 1

  function openModal(component: Component, props: Record<string, unknown> = {}): number {
    const id = nextId++
    // markRaw: a component definition must not be made deeply reactive (Vue warns, and it is wasteful)
    state.modals.push({ id, component: markRaw(component), props })
    return id
  }

  function closeModal(id: number): boolean {
    const i = state.modals.findIndex((m) => m.id === id)
    if (i === -1) return false
    state.modals.splice(i, 1)
    return true
  }

  function closeTopModal(): boolean {
    const top = state.modals[state.modals.length - 1]
    return top ? closeModal(top.id) : false
  }

  function showToast(kind: ToastKind, message: string, opts: { duration?: number } = {}): number {
    const id = nextId++
    const duration = opts.duration ?? DEFAULT_TOAST_MS
    if (!Number.isFinite(duration) || duration < 0) throw new RangeError('duration must be a number >= 0')
    // message is rendered with {{ }} (escaped), never v-html, so it cannot inject markup
    state.toasts.push({ id, kind, message: String(message).slice(0, MAX_MESSAGE), duration })
    if (state.toasts.length > MAX_TOASTS) state.toasts.splice(0, state.toasts.length - MAX_TOASTS)
    return id
  }

  function closeToast(id: number): boolean {
    const i = state.toasts.findIndex((t) => t.id === id)
    if (i === -1) return false
    state.toasts.splice(i, 1)
    return true
  }

  const toast = {
    success: (m: string, o?: { duration?: number }) => showToast('success', m, o),
    error: (m: string, o?: { duration?: number }) => showToast('error', m, o),
    info: (m: string, o?: { duration?: number }) => showToast('info', m, o),
    close: closeToast,
  }

  return { state: readonly(state), openModal, closeModal, closeTopModal, toast }
}

export type Overlay = ReturnType<typeof createOverlay>

const shared = createOverlay()
/** The app-wide instance: any component can `const { openModal, toast } = useOverlay()`. */
export function useOverlay(): Overlay {
  return shared
}
