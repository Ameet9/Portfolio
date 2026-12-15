<script setup lang="ts">
import { lazyWidget } from '../lib/lazyWidget'
import WidgetFrame from './WidgetFrame.vue'

// Each import() is a separate chunk, fetched only when this component renders (not part of the entry bundle).
const RevenueChart = lazyWidget(() => import('../widgets/RevenueChart.vue'))
const RecentOrdersTable = lazyWidget(() => import('../widgets/RecentOrdersTable.vue'))
const StatsPanel = lazyWidget(() => import('../widgets/StatsPanel.vue'))
</script>

<template>
  <main>
    <h1>Dashboard</h1>
    <p class="hint">Each panel loads on its own. Try <code>?stats=5000</code> or <code>?fail=orders</code>.</p>
    <div class="grid">
      <WidgetFrame title="Revenue" :component="RevenueChart" />
      <WidgetFrame title="Recent orders" :component="RecentOrdersTable" />
      <WidgetFrame class="wide" title="Key stats" :component="StatsPanel" />
    </div>
  </main>
</template>

<style>
body { font-family: system-ui, sans-serif; background: #f6f7f9; color: #1c2430; margin: 0; }
main { max-width: 860px; margin: 1.5rem auto; padding: 0 1rem; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.wide { grid-column: 1 / -1; }
.hint { color: #55606e; font-size: .85rem; }
@media (max-width: 640px) { .grid { grid-template-columns: 1fr; } }
</style>
