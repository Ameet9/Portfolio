<script setup lang="ts">
import { ref } from 'vue'
import HeadlessTable from './components/HeadlessTable.vue'
import type { Column } from './lib/useTable'

interface Person { id: number; name: string; role: string; salary: number | null; joined: Date }
const roles = ['Engineer', 'Designer', 'Manager', 'Analyst']
const people = ref<Person[]>(
  Array.from({ length: 37 }, (_, i) => ({
    id: i + 1,
    name: ['Ada', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Barbara', 'Ken'][i % 7] + ' #' + (i + 1),
    role: roles[(i * 3) % 4],
    salary: i % 9 === 0 ? null : 50000 + ((i * 7919) % 60000),
    joined: new Date(2018 + (i % 7), (i * 5) % 12, 1 + (i % 27)),
  })),
)
const columns: Column<Person>[] = [
  { key: 'name', label: 'Name' },
  { key: 'role', label: 'Role' },
  { key: 'salary', label: 'Salary' },
  { key: 'joined', label: 'Joined', accessor: (p) => p.joined },
]
const options = { rowId: (p: Person) => p.id, pageSize: 8 }
const fmt = (c: string, v: unknown) =>
  v === null || v === undefined ? '—' : v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}` : c === 'salary' ? '$' + (v as number).toLocaleString() : String(v)
</script>

<template>
  <main>
    <h1>HeadlessTable</h1>
    <p class="hint">One composable, your markup. Click a header to sort, Shift+click to multi-sort, Enter/Space works too.</p>
    <HeadlessTable :data="people" :columns="columns" :options="options" v-slot="t">
      <div class="bar">
        <input v-model="t.search.value" placeholder="Search all columns" aria-label="Search" />
        <input v-model="t.columnFilters.role" placeholder="Role contains…" aria-label="Filter role" />
        <span>{{ t.totalRows }} rows · {{ t.selected.value.size }} selected</span>
        <button @click="t.clearSelection()" :disabled="!t.selected.value.size">Clear selection</button>
      </div>
      <table>
        <thead>
          <tr>
            <th>
              <input type="checkbox" aria-label="Select page" :checked="t.allOnPageSelected.value"
                :indeterminate="t.someOnPageSelected.value" @change="t.toggleAllOnPage()" />
            </th>
            <th v-for="c in t.columns" :key="c.key" v-bind="t.headerProps(c.key)" scope="col">
              {{ c.label }}
              <span aria-hidden="true">{{ t.ariaSort(c.key) === 'ascending' ? '▲' : t.ariaSort(c.key) === 'descending' ? '▼' : '' }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in t.rows.value" :key="row.id" :class="{ sel: t.selected.value.has(row.id) }">
            <td><input type="checkbox" :aria-label="'Select ' + row.name" :checked="t.selected.value.has(row.id)" @change="t.toggleRow(row.id)" /></td>
            <td v-for="c in t.columns" :key="c.key">{{ fmt(c.key, t.valueOf(row, c.key)) }}</td>
          </tr>
          <tr v-if="!t.rows.value.length"><td colspan="5">No rows match.</td></tr>
        </tbody>
      </table>
      <nav class="pager">
        <button @click="t.setPage(t.page.value - 1)" :disabled="t.page.value <= 1">Prev</button>
        <span>Page {{ t.page.value }} / {{ t.pageCount.value }}</span>
        <button @click="t.setPage(t.page.value + 1)" :disabled="t.page.value >= t.pageCount.value">Next</button>
      </nav>
    </HeadlessTable>
  </main>
</template>

<style>
body { font-family: system-ui, sans-serif; margin: 2rem; color: #1b1f24; }
.hint { color: #57606a; }
.bar, .pager { display: flex; gap: .75rem; align-items: center; margin: .75rem 0; }
table { border-collapse: collapse; width: 100%; max-width: 760px; }
th, td { border-bottom: 1px solid #d0d7de; padding: .4rem .6rem; text-align: left; }
th[aria-sort] { cursor: pointer; user-select: none; }
th:focus-visible { outline: 2px solid #0969da; outline-offset: -2px; }
tr.sel { background: #ddf4ff; }
</style>
