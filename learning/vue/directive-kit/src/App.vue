<script setup lang="ts">
import { ref } from 'vue'
import { can, setPermissions } from './directives'

const open = ref(false)
const tip = ref('Opens the menu')
const role = ref<'guest' | 'editor' | 'admin'>('guest')
const perms = { guest: [], editor: ['edit'], admin: ['edit', 'admin'] } as const
function setRole(r: 'guest' | 'editor' | 'admin') { role.value = r; setPermissions(perms[r]) }
setRole('guest')
</script>

<template>
  <main>
    <h1>DirectiveKit</h1>

    <section>
      <h2>v-click-outside</h2>
      <button type="button" @click="open = !open" v-tooltip="tip">Menu</button>
      <ul v-if="open" v-click-outside="() => (open = false)" class="menu"><li>Profile</li><li>Sign out</li></ul>
    </section>

    <section>
      <h2>v-tooltip</h2>
      <input v-model="tip" aria-label="tooltip text" /> <button type="button" v-tooltip.bottom="'Bottom tip'">Hover or focus me</button>
    </section>

    <section>
      <h2>v-permission (UX only, not security)</h2>
      <p>Role: <button v-for="r in (['guest', 'editor', 'admin'] as const)" :key="r" type="button" :aria-pressed="role === r" @click="setRole(r)">{{ r }}</button></p>
      <button type="button" v-permission="'edit'">Edit (editor or admin)</button>
      <button type="button" v-permission="['admin']">Delete everything (admin)</button>
      <p>can('edit') = {{ can('edit') }}</p>
    </section>
  </main>
</template>

<style>
main { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; }
.menu { border: 1px solid #aaa; padding: .5rem 1rem; list-style: none; width: 10rem; }
button { margin-right: .4rem; } button[aria-pressed=true] { font-weight: 700; }
</style>
