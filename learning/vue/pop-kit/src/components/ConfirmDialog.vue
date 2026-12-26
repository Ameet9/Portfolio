<script setup lang="ts">
defineProps<{ title: string; message: string; allowNested?: boolean }>()
const emit = defineEmits<{ close: []; confirm: []; nested: [] }>()
</script>

<template>
  <h2 style="margin: 0 0 8px">{{ title }}</h2>
  <p style="margin: 0 0 16px">{{ message }}</p>
  <div style="display: flex; gap: 8px; justify-content: flex-end">
    <button v-if="allowNested" type="button" @click="emit('nested')">Open another</button>
    <button type="button" @click="emit('close')">Cancel</button>
    <button type="button" @click="emit('confirm'); emit('close')">Confirm</button>
  </div>
</template>
