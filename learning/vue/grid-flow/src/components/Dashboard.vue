<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DEFAULT_WIDGETS, DragSession, Widget as WidgetModel, clampToContainer, keyboardStep, snapWidget } from '../lib/layout'
import { debounce, loadWidgets, saveWidgets } from '../lib/storage'
import WidgetView from './Widget.vue'

const SAVE_DELAY_MS = 300

// ref (not reactive) for the array: whole-array replacement on resize/reset stays reactive, and
// `.value` makes it obvious where state is read or written. reactive() would lose reactivity if the
// array were reassigned or destructured.
const widgets = ref<WidgetModel[]>(loadWidgets())
const container = ref<HTMLElement | null>(null)
const containerWidth = ref(0)
const activeId = ref<string | null>(null)

let session: DragSession | null = null
let observer: ResizeObserver | null = null

// Visual updates are synchronous (smooth drag); only PERSISTENCE is debounced. Writing localStorage
// synchronously on every mousemove would block the main thread and make the drag itself janky.
const persist = debounce((value: WidgetModel[]) => saveWidgets(value), SAVE_DELAY_MS)
watch(widgets, (value) => persist(value), { deep: true })

function replace(updated: WidgetModel) {
  const i = widgets.value.findIndex((w) => w.id === updated.id)
  if (i !== -1) widgets.value[i] = updated
}

function begin(widget: WidgetModel, mode: 'move' | 'resize', ev: MouseEvent) {
  if (ev.button !== 0) return
  endDrag() // never stack listeners if a mouseup was missed
  session = new DragSession(mode, { ...widget }, { x: ev.clientX, y: ev.clientY })
  activeId.value = widget.id
  // Listen on window, not the widget: the cursor routinely outruns the element mid-drag.
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

function onMove(ev: MouseEvent) {
  if (!session || !activeId.value) return
  replace({ ...session.update({ x: ev.clientX, y: ev.clientY }, containerWidth.value), id: activeId.value })
}

function onUp() {
  const id = activeId.value
  const current = widgets.value.find((w) => w.id === id)
  if (current) replace(snapWidget(current, containerWidth.value)) // snap on drop
  endDrag()
}

function endDrag() {
  window.removeEventListener('mousemove', onMove)
  window.removeEventListener('mouseup', onUp)
  session = null
  activeId.value = null
}

function onKey(widget: WidgetModel, ev: KeyboardEvent) {
  const next = keyboardStep(widget, ev.key, ev.shiftKey, containerWidth.value)
  if (!next) return
  ev.preventDefault()
  replace(next)
}

function reset() {
  widgets.value = structuredClone(DEFAULT_WIDGETS)
}

onMounted(() => {
  if (!container.value) return
  // ResizeObserver, not window 'resize': it fires when THIS element changes size for any reason
  // (a collapsing side panel, a split pane), not only when the browser window does.
  observer = new ResizeObserver(([entry]) => {
    containerWidth.value = entry.contentRect.width
    widgets.value = clampToContainer(widgets.value, containerWidth.value)
  })
  observer.observe(container.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  endDrag()
  persist.flush(widgets.value) // do not lose the last drag to a pending debounce
})
</script>

<template>
  <main class="page">
    <h1>GridFlow</h1>
    <p>Drag a header to move, drag the corner to resize (arrow keys / Shift+arrows work too). Layout is saved.
      <button type="button" @click="reset">Reset</button></p>
    <div ref="container" class="canvas">
      <WidgetView
        v-for="w in widgets"
        :key="w.id"
        :widget="w"
        :active="w.id === activeId"
        @begin="(mode, ev) => begin(w, mode, ev)"
        @key="(ev) => onKey(w, ev)"
      />
    </div>
  </main>
</template>

<style scoped>
.page { max-width: 900px; margin: 24px auto; font-family: system-ui, sans-serif; }
.canvas { position: relative; height: 480px; border: 1px dashed #94a3b8; border-radius: 8px; resize: horizontal; overflow: hidden; background: #f8fafc; }
</style>
