<script setup lang="ts">
import { fetchSimulated } from '../lib/sim'

// Top-level await makes setup() async, which is what <Suspense> waits on.
const months = await fetchSimulated('revenue', [
  { m: 'Jan', v: 42 }, { m: 'Feb', v: 55 }, { m: 'Mar', v: 48 }, { m: 'Apr', v: 71 }, { m: 'May', v: 66 }, { m: 'Jun', v: 90 },
])
const max = Math.max(...months.map((x) => x.v))
</script>

<template>
  <svg viewBox="0 0 240 110" role="img" aria-label="Monthly revenue in thousands" class="chart">
    <g v-for="(x, i) in months" :key="x.m">
      <rect :x="10 + i * 38" :y="90 - (x.v / max) * 80" width="26" :height="(x.v / max) * 80" rx="3" fill="#2459d6" />
      <text :x="23 + i * 38" y="104" text-anchor="middle" font-size="9">{{ x.m }}</text>
    </g>
  </svg>
</template>

<style scoped>.chart { width: 100%; height: auto; }</style>
