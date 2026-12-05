<script setup lang="ts">
import { inject } from 'vue'
import { WIZARD_KEY } from '../composables/useWizard'

const { data, errors } = inject(WIZARD_KEY)!
</script>

<template>
  <div class="step">
    <fieldset>
      <legend>Plan</legend>
      <label><input v-model="data.plan" type="radio" value="free" /> Free</label>
      <label><input v-model="data.plan" type="radio" value="pro" /> Pro</label>
    </fieldset>
    <p v-if="errors.plan" class="err" role="alert">{{ errors.plan }}</p>
    <label><input v-model="data.newsletter" type="checkbox" /> Send me the newsletter</label>
  </div>
</template>
