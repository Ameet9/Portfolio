<script setup lang="ts" generic="T">
import { toRef } from 'vue'
import { useTable, type Column, type TableOptions } from '../lib/useTable'

const props = defineProps<{ data: T[]; columns: Column<T>[]; options: TableOptions<T> }>()
// Renderless: owns the state and renders only what the slot returns.
// `columns` and `options` are read once; give the component a new :key to change them.
const table = useTable<T>(toRef(props, 'data') as never, props.columns, props.options)
defineExpose({ table })
</script>

<template>
  <slot v-bind="table" />
</template>
