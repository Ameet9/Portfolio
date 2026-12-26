<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useOverlay, type Overlay } from '../lib/overlay'
import ModalFrame from './ModalFrame.vue'
import ToastItem from './ToastItem.vue'

const props = defineProps<{ overlay?: Overlay; target?: string }>()
const overlay = props.overlay ?? useOverlay()
const target = props.target ?? '#overlay-root'

// The plan puts <div id="overlay-root"> in index.html; create it if the host app forgot, instead of failing.
if (typeof document !== 'undefined' && !document.querySelector(target) && target.startsWith('#')) {
  const el = document.createElement('div')
  el.id = target.slice(1)
  document.body.appendChild(el)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && overlay.state.modals.length > 0) {
    e.preventDefault()
    overlay.closeTopModal() // topmost ONLY: ESC must not close the whole stack
  }
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport :to="target">
    <div class="host">
      <ModalFrame
        v-for="(m, i) in overlay.state.modals"
        :key="m.id"
        :style="{ zIndex: 1000 + i }"
        :label="String(m.props.title ?? 'Dialog')"
        @close="overlay.closeModal(m.id)"
      >
        <component :is="m.component" v-bind="m.props" @close="overlay.closeModal(m.id)" />
      </ModalFrame>
      <div class="toasts" aria-live="polite">
        <ToastItem v-for="t in overlay.state.toasts" :key="t.id" :toast="t" @close="overlay.toast.close(t.id)" />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.toasts { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: column; gap: 8px; z-index: 2000; }
</style>
