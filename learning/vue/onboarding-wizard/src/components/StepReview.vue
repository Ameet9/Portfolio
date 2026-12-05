<script setup lang="ts">
import { inject } from 'vue'
import { WIZARD_KEY } from '../composables/useWizard'

const { data } = inject(WIZARD_KEY)!
</script>

<template>
  <!-- Mustache interpolation escapes user input, so no XSS from stored drafts -->
  <dl class="step">
    <dt>Name</dt><dd>{{ data.name }}</dd>
    <dt>Email</dt><dd>{{ data.email }}</dd>
    <dt>Age</dt><dd>{{ data.age }}</dd>
    <dt>Plan</dt><dd>{{ data.plan }}</dd>
    <dt>Newsletter</dt><dd>{{ data.newsletter ? 'Yes' : 'No' }}</dd>
  </dl>
</template>
