<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { highlight } from '../lib/highlight'
import { useDebouncedSearch, type Options, type SearchFn } from '../lib/useDebouncedSearch'

interface Row { id: number; name: string }
const props = defineProps<{ search: SearchFn<Row>; options?: Options; label?: string }>()
const emit = defineEmits<{ select: [row: Row] }>()

const { query, results, loading, error } = useDebouncedSearch<Row>(props.search, props.options)
const open = ref(false)
const active = ref(-1)
const listId = `qf-list-${Math.random().toString(36).slice(2, 8)}`
const optionId = (i: number) => `${listId}-opt-${i}`
const expanded = computed(() => open.value && (results.value.length > 0 || loading.value || !!error.value || query.value.trim() !== ''))
watch(results, () => { active.value = -1 })

function pick(row: Row) { emit('select', row); query.value = row.name; open.value = false }
function onKey(e: KeyboardEvent) {
  const n = results.value.length
  if (e.key === 'ArrowDown') { e.preventDefault(); open.value = true; if (n) active.value = (active.value + 1) % n }
  else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) active.value = (active.value - 1 + n) % n }
  else if (e.key === 'Enter' && active.value >= 0) { e.preventDefault(); pick(results.value[active.value]) }
  else if (e.key === 'Escape') { open.value = false; active.value = -1 }
}
</script>

<template>
  <div class="qf">
    <label :for="listId + '-input'">{{ label ?? 'Search products' }}</label>
    <input :id="listId + '-input'" v-model="query" type="text" role="combobox" autocomplete="off"
      aria-autocomplete="list" :aria-expanded="expanded" :aria-controls="listId"
      :aria-activedescendant="active >= 0 ? optionId(active) : undefined"
      @focus="open = true" @input="open = true" @keydown="onKey" @blur="open = false" />
    <span class="status" role="status" aria-live="polite">
      <template v-if="loading">Searching…</template>
      <template v-else-if="error">{{ error }}</template>
      <template v-else-if="query.trim() && open">{{ results.length }} result{{ results.length === 1 ? '' : 's' }}</template>
    </span>
    <ul v-show="expanded && results.length" :id="listId" role="listbox">
      <li v-for="(r, i) in results" :id="optionId(i)" :key="r.id" role="option" :aria-selected="i === active"
        :class="{ active: i === active }" @mousedown.prevent="pick(r)">
        <template v-for="(seg, j) in highlight(r.name, query)" :key="j"><mark v-if="seg.match">{{ seg.text }}</mark><template v-else>{{ seg.text }}</template></template>
      </li>
    </ul>
  </div>
</template>

<style>
.qf { position: relative; max-width: 360px; font-family: system-ui, sans-serif; }
.qf label { display: block; font-weight: 600; margin-bottom: .25rem; }
.qf input { width: 100%; padding: .5rem; box-sizing: border-box; }
.qf .status { display: block; min-height: 1.2em; font-size: .85rem; color: #57606a; }
.qf ul { list-style: none; margin: 0; padding: 0; border: 1px solid #d0d7de; border-radius: 6px; max-height: 260px; overflow: auto; }
.qf li { padding: .35rem .5rem; cursor: pointer; }
.qf li.active, .qf li:hover { background: #ddf4ff; }
.qf mark { background: #fff3a3; }
</style>
