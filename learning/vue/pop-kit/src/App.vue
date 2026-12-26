<script setup lang="ts">
import ConfirmDialog from './components/ConfirmDialog.vue'
import OverlayHost from './components/OverlayHost.vue'
import { useOverlay } from './lib/overlay'

const { openModal, toast } = useOverlay()

function confirm(depth = 1) {
  openModal(ConfirmDialog, {
    title: `Confirm #${depth}`,
    message: 'Any component can open this with one call.',
    allowNested: depth < 3,
    onConfirm: () => toast.success(`Confirmed #${depth}`),
    onNested: () => confirm(depth + 1),
  })
}
</script>

<template>
  <main style="font-family: system-ui; padding: 24px; overflow: hidden; height: 240px; position: relative; z-index: 0; border: 1px dashed #94a3b8">
    <h1>PopKit</h1>
    <p>This box has <code>overflow:hidden</code> and its own stacking context. The modals still render on top because they are teleported.</p>
    <button type="button" @click="confirm()">Open modal</button>
    <button type="button" @click="toast.success('Saved')">Success toast</button>
    <button type="button" @click="toast.error('Something failed')">Error toast</button>
    <button type="button" @click="toast.info('Sticky until closed', { duration: 0 })">Sticky toast</button>
  </main>
  <OverlayHost />
</template>
