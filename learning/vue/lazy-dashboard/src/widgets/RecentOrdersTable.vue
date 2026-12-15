<script setup lang="ts">
import { fetchSimulated } from '../lib/sim'

const rows = await fetchSimulated('orders', [
  { id: 1042, who: 'Asha Rao', total: 69.98 }, { id: 1041, who: 'Ben Cole', total: 189.99 },
  { id: 1040, who: 'Chitra Nair', total: 24.5 }, { id: 1039, who: 'Dev Patel', total: 310.0 },
])
const money = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD' })
</script>

<template>
  <table>
    <thead><tr><th>#</th><th>Customer</th><th>Total</th></tr></thead>
    <tbody>
      <tr v-for="r in rows" :key="r.id"><td>{{ r.id }}</td><td>{{ r.who }}</td><td>{{ money(r.total) }}</td></tr>
    </tbody>
  </table>
</template>

<style scoped>table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: .25rem .4rem; border-bottom: 1px solid #e3e6ea; }</style>
