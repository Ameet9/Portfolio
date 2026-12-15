<script setup lang="ts">
import { fetchSimulated } from '../lib/sim'

const stats = await fetchSimulated('stats', [
  { label: 'Active users', value: '12,480' }, { label: 'Conversion', value: '3.4%' }, { label: 'Avg. order', value: '$84.20' },
])
</script>

<template>
  <dl class="stats">
    <div v-for="s in stats" :key="s.label"><dt>{{ s.label }}</dt><dd>{{ s.value }}</dd></div>
  </dl>
</template>

<style scoped>.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: .5rem; margin: 0; } dt { font-size: .75rem; color: #55606e; } dd { margin: 0; font-size: 1.25rem; font-weight: 600; }</style>
