<script setup lang="ts">
import { reactive, ref } from 'vue'
import TypeaheadBox from './components/TypeaheadBox.vue'
import { makeSearch } from './lib/mockApi'

const mode = ref<'naive' | 'fixed'>('fixed')
const requests = reactive<string[]>([])
// Short queries are slower than long ones, the exact network condition that makes the naive version show stale results.
const search = makeSearch({ latency: (q) => (q.length <= 1 ? 900 : 150), onRequest: (q) => requests.push(q) })
const naive = { debounce: false, cancel: false, guard: false }
const fixed = { delay: 300, debounce: true, cancel: true, guard: true }
const picked = ref('')
</script>

<template>
  <main style="margin: 2rem; font-family: system-ui, sans-serif">
    <h1>QuickFind</h1>
    <p>Type <b>lap</b> quickly. The one-letter request is deliberately slow (900 ms) and the longer ones fast.</p>
    <label><input type="radio" value="naive" v-model="mode" /> naive (search on every key, no cancel, no guard)</label><br />
    <label><input type="radio" value="fixed" v-model="mode" /> fixed (debounce + abort + sequence guard)</label>
    <TypeaheadBox :key="mode" :search="search" :options="mode === 'naive' ? naive : fixed" @select="(r) => (picked = r.name)" />
    <p>Requests sent: <b data-testid="count">{{ requests.length }}</b> <small>({{ requests.join(' → ') }})</small></p>
    <p v-if="picked">Selected: {{ picked }}</p>
  </main>
</template>
