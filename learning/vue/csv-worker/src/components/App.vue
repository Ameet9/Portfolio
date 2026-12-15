<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { aggregateCsv, Aggregate, generateCsv } from '../lib/aggregate'
import { MAX_BYTES } from '../lib/protocol'
import { WorkerPool, WorkerLike } from '../lib/workerPool'

const clicks = ref(0)
const source = shallowRef<string | File | null>(null)     // shallow: don't proxy a 5 MB string / File
const sourceLabel = ref('nothing loaded')
const progress = ref(0)
const running = ref<'main' | 'worker' | null>(null)
const error = ref('')
const result = shallowRef<Aggregate | null>(null)
const lastMs = ref<number | null>(null)
const lastMode = ref('')
const stallMs = ref(0)

// Heartbeat: a 25 ms timer. When the main thread is blocked the timer fires late; the largest lateness is the UI stall.
let beat: ReturnType<typeof setInterval>, last = performance.now(), maxGap = 0
let beatWaiters: Array<() => void> = []
onMounted(() => {
  beat = setInterval(() => {
    const n = performance.now(); maxGap = Math.max(maxGap, n - last - 25); last = n
    const w = beatWaiters; beatWaiters = []; w.forEach((f) => f())
  }, 25)
})
// Resolve after `n` real heartbeat ticks. A late tick fires only after the blocked work returns,
// so reading maxGap before it has fired (a fixed timeout) would report the PREVIOUS run's stall.
const afterBeats = (n: number) => new Promise<void>((resolve) => {
  const step = (left: number) => beatWaiters.push(left <= 1 ? resolve : () => step(left - 1))
  step(n)
})

const pool = new WorkerPool(() => new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike)
onBeforeUnmount(() => { clearInterval(beat); pool.close() })   // forgotten workers keep running and hold memory

function generate() {
  source.value = generateCsv(200_000)
  sourceLabel.value = '200,000 generated rows'
  error.value = ''
}

function pick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  if (f.size > MAX_BYTES) { error.value = 'File too large (limit 100 MB)'; return }
  source.value = f
  sourceLabel.value = `${f.name} (${(f.size / 1e6).toFixed(1)} MB)`
  error.value = ''
}

async function run(mode: 'main' | 'worker') {
  if (!source.value || running.value) return
  running.value = mode; error.value = ''; progress.value = 0; result.value = null
  maxGap = 0; last = performance.now()
  const t0 = performance.now()
  try {
    if (mode === 'main') {
      // Deliberately naive: everything on the UI thread, so nothing can repaint until it returns.
      const text = typeof source.value === 'string' ? source.value : await source.value.text()
      await new Promise((r) => setTimeout(r, 30))               // let the "running" state paint first
      result.value = aggregateCsv(text)
      progress.value = 100
    } else {
      const done = await pool.run(source.value, (p) => { progress.value = p })
      result.value = done.result; progress.value = 100
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed'
  } finally {
    lastMs.value = Math.round(performance.now() - t0)
    lastMode.value = mode === 'main' ? 'main thread' : 'web worker'
    await afterBeats(2)
    stallMs.value = Math.round(maxGap)
    running.value = null
  }
}

const rows = computed(() => Object.entries(result.value?.byCategoryCents ?? {}).sort((a, b) => b[1] - a[1]))
const money = (c: number) => (c / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' })
</script>

<template>
  <main>
    <h1>CSV on a Web Worker</h1>
    <section class="controls">
      <button @click="generate">Generate 200k rows</button>
      <label>or choose a CSV <input type="file" accept=".csv,text/csv" @change="pick" /></label>
      <p>Source: <strong>{{ sourceLabel }}</strong></p>
      <button :disabled="!source || !!running" @click="run('main')">Process on main thread</button>
      <button :disabled="!source || !!running" @click="run('worker')">Process in Web Worker</button>
    </section>

    <section>
      <button id="spam" @click="clicks++">Click me while it runs: {{ clicks }}</button>
      <progress :value="progress" max="100" aria-label="Progress"></progress> {{ progress }}%
      <p v-if="running" role="status">Running on {{ running === 'main' ? 'the main thread' : 'a worker' }}...</p>
      <p v-if="error" role="alert" class="err">{{ error }}</p>
      <p v-if="lastMs !== null">Last run ({{ lastMode }}): <strong>{{ lastMs }} ms</strong>, longest UI stall <strong>{{ stallMs }} ms</strong></p>
    </section>

    <section v-if="result">
      <h2>{{ result.rows.toLocaleString() }} rows <small v-if="result.skipped">({{ result.skipped }} malformed skipped)</small></h2>
      <table>
        <tr v-for="[cat, c] in rows" :key="cat"><th>{{ cat }}</th><td>{{ money(c) }}</td></tr>
      </table>
    </section>
  </main>
</template>

<style>
body { font-family: system-ui, sans-serif; background: #f6f7f9; color: #1c2430; margin: 0; }
main { max-width: 640px; margin: 2rem auto; padding: 0 1rem; }
section { background: #fff; border: 1px solid #dde1e7; border-radius: 8px; padding: .75rem 1rem; margin-top: 1rem; }
button { cursor: pointer; padding: .35rem .8rem; margin-right: .5rem; }
button:focus-visible { outline: 2px solid #2459d6; outline-offset: 2px; }
.err { color: #b3261e; }
th { text-align: left; padding-right: 2rem; }
</style>
