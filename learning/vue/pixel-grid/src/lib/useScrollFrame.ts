import { onBeforeUnmount, ref, type Ref } from 'vue'

/**
 * Scroll handling that does at most ONE state update per animation frame, however many scroll events arrive in it.
 * Returns the (throttled) scroll position and the handler to attach to @scroll. `raf`/`caf` are injectable for tests.
 */
export function useScrollFrame(raf: (cb: FrameRequestCallback) => number = (cb) => requestAnimationFrame(cb),
                               caf: (id: number) => void = (id) => cancelAnimationFrame(id)) {
  const top: Ref<number> = ref(0)
  const left: Ref<number> = ref(0)
  let pending: number | null = null
  let latest = { top: 0, left: 0 }
  let updates = 0

  function onScroll(e: Event) {
    const el = e.currentTarget as HTMLElement
    latest = { top: el.scrollTop, left: el.scrollLeft } // read cheap values now, apply on the next frame
    if (pending !== null) return
    pending = raf(() => {
      pending = null
      updates++
      top.value = latest.top
      left.value = latest.left
    })
  }

  onBeforeUnmount(() => {
    if (pending !== null) caf(pending)
  })

  return { top, left, onScroll, get updates() { return updates } }
}
