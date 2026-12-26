<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { focusableIn, trapTab } from '../lib/focus'

const props = defineProps<{ label: string }>()
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLElement | null>(null)
let opener: HTMLElement | null = null

onMounted(() => {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const el = dialog.value
  if (el) (focusableIn(el)[0] ?? el).focus()
})
onBeforeUnmount(() => {
  // restore focus to whatever opened us, if it is still in the page
  if (opener && opener.isConnected) opener.focus()
})

function onKeydown(e: KeyboardEvent) {
  if (dialog.value) trapTab(e, dialog.value)
}
</script>

<template>
  <div class="backdrop" data-testid="backdrop" @mousedown.self="emit('close')">
    <div ref="dialog" class="dialog" role="dialog" aria-modal="true" :aria-label="props.label" tabindex="-1" @keydown="onKeydown">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); display: grid; place-items: center; }
.dialog { background: #fff; color: #0f172a; border-radius: 12px; padding: 20px; min-width: 280px; max-width: 90vw; box-shadow: 0 20px 50px rgba(0,0,0,.35); }
</style>
