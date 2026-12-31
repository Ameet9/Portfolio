<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from './i18n'

const { t, locale, setLocale, loading } = useI18n()
const count = ref(1)
const name = ref('Ameet')
</script>

<template>
  <main style="font-family: system-ui; max-width: 28rem; margin: 2rem auto">
    <label>
      Language
      <select :value="locale" :disabled="loading" @change="setLocale(($event.target as HTMLSelectElement).value)">
        <option value="en">English</option>
        <option value="hi">हिन्दी</option>
      </select>
    </label>
    <h1>{{ t('greeting.hello', { name }) }}</h1>
    <h2>{{ t('cart.title') }}</h2>
    <p data-testid="count">{{ t('cart.item', { count }) }}</p>
    <button @click="count = Math.max(0, count - 1)">−</button>
    <button @click="count++">+</button>
    <p><button>{{ t('actions.checkout') }}</button></p>
    <p>{{ t('only_en') }} <small>(missing in hi → falls back to en)</small></p>
    <p>{{ t('nope.missing') }} <small>(missing everywhere → raw key)</small></p>
  </main>
</template>
