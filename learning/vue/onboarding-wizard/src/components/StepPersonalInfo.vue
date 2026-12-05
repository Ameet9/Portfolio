<script setup lang="ts">
import { inject } from 'vue'
import { WIZARD_KEY } from '../composables/useWizard'

const wizard = inject(WIZARD_KEY)!
const { data, errors } = wizard
</script>

<template>
  <div class="step">
    <label>Name <input v-model="data.name" autocomplete="name" /></label>
    <p v-if="errors.name" class="err" role="alert">{{ errors.name }}</p>
    <label>Email <input v-model="data.email" type="email" autocomplete="email" /></label>
    <p v-if="errors.email" class="err" role="alert">{{ errors.email }}</p>
    <label>Age <input v-model.number="data.age" type="number" /></label>
    <p v-if="errors.age" class="err" role="alert">{{ errors.age }}</p>
  </div>
</template>
