<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import type { ToastEntry } from '../lib/overlay'

const props = defineProps<{ toast: ToastEntry }>()
const emit = defineEmits<{ close: [] }>()

let timer: ReturnType<typeof setTimeout> | undefined
let remaining = props.toast.duration
let armedAt = 0

function arm() {
  if (props.toast.duration === 0) return // sticky
  armedAt = Date.now()
  timer = setTimeout(() => emit('close'), remaining)
}
function pause() {
  if (timer === undefined) return
  clearTimeout(timer)
  timer = undefined
  remaining = Math.max(0, remaining - (Date.now() - armedAt)) // resume with what was LEFT, not a full restart
}
function resume() {
  if (timer === undefined) arm()
}

onMounted(arm)
onBeforeUnmount(() => timer !== undefined && clearTimeout(timer))
</script>

<template>
  <div
    class="toast"
    :class="toast.kind"
    :role="toast.kind === 'error' ? 'alert' : 'status'"
    @mouseenter="pause"
    @mouseleave="resume"
    @focusin="pause"
    @focusout="resume"
  >
    <span class="msg">{{ toast.message }}</span>
    <button type="button" aria-label="Dismiss notification" @click="emit('close')">×</button>
  </div>
</template>

<style scoped>
.toast { display: flex; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 14px; border-radius: 8px; color: #fff; min-width: 240px; box-shadow: 0 6px 20px rgba(0,0,0,.3); }
.success { background: #15803d; } .error { background: #b91c1c; } .info { background: #1d4ed8; }
button { background: transparent; border: 0; color: inherit; font-size: 18px; cursor: pointer; }
</style>
