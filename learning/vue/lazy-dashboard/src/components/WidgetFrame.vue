<script setup lang="ts">
import { onErrorCaptured, ref, type Component } from 'vue'

defineProps<{ title: string; component: Component }>()

const error = ref<string | null>(null)
const attempt = ref(0)

// Error boundary for THIS widget only: stop propagation (return false) so siblings and the page keep working.
onErrorCaptured((err) => {
  error.value = err instanceof Error ? err.message : String(err)
  return false
})

function retry() {
  error.value = null
  attempt.value++          // new key -> fresh Suspense -> the widget's setup runs again
}
</script>

<template>
  <section class="widget" :aria-label="title">
    <h2>{{ title }}</h2>
    <div v-if="error" role="alert" class="err">
      <p>Couldn't load: {{ error }}</p>
      <button type="button" @click="retry">Retry</button>
    </div>
    <Suspense v-else :key="attempt">
      <component :is="component" />
      <template #fallback>
        <div class="skeleton" role="status" aria-live="polite">Loading {{ title }}...</div>
      </template>
    </Suspense>
  </section>
</template>

<style scoped>
.widget { background: #fff; border: 1px solid #dde1e7; border-radius: 8px; padding: .75rem 1rem; min-height: 9rem; }
h2 { margin: 0 0 .5rem; font-size: 1rem; }
.skeleton { color: #55606e; background: linear-gradient(90deg, #eef0f3 25%, #f8f9fb 50%, #eef0f3 75%); background-size: 200% 100%; animation: shimmer 1.2s infinite; border-radius: 4px; padding: 1.5rem .5rem; }
.err { color: #b3261e; }
@keyframes shimmer { to { background-position: -200% 0; } }
</style>
