<script setup lang="ts">
import { provide } from 'vue'
import StepPersonalInfo from './components/StepPersonalInfo.vue'
import StepPreferences from './components/StepPreferences.vue'
import StepReview from './components/StepReview.vue'
import { useWizard, WIZARD_KEY } from './composables/useWizard'
import { STEP_TITLES } from './composables/validation'

const wizard = useWizard()
provide(WIZARD_KEY, wizard)   // steps inject it: no prop drilling
const { currentStep, isLastStep, submitted, next, back, submit } = wizard
const steps = [StepPersonalInfo, StepPreferences, StepReview]
</script>

<template>
  <main class="wizard">
    <h1>Onboarding</h1>
    <p v-if="submitted" class="ok" role="status">Welcome aboard! Your details were submitted.</p>
    <template v-else>
      <ol class="progress">
        <li v-for="(title, i) in STEP_TITLES" :key="title" :class="{ active: i === currentStep, done: i < currentStep }">
          {{ title }}
        </li>
      </ol>
      <component :is="steps[currentStep]" />
      <div class="nav">
        <button :disabled="currentStep === 0" @click="back">Back</button>
        <button v-if="!isLastStep" @click="next">Next</button>
        <button v-else @click="submit">Submit</button>
      </div>
    </template>
  </main>
</template>

<style>
body { font-family: system-ui, sans-serif; background: #f6f7f9; margin: 0; }
.wizard { max-width: 460px; margin: 3rem auto; background: #fff; padding: 1.5rem; border-radius: 10px; box-shadow: 0 2px 10px #0001; }
.progress { display: flex; gap: .5rem; padding: 0; list-style: none; font-size: .8rem; }
.progress li { flex: 1; padding: .4rem; border-bottom: 3px solid #ddd; color: #777; }
.progress li.active { border-color: #2563eb; color: #111; font-weight: 600; }
.progress li.done { border-color: #16a34a; }
.step { display: grid; gap: .6rem; margin: 1rem 0; }
.step label { display: grid; gap: .2rem; }
input:not([type=radio]):not([type=checkbox]) { padding: .5rem; border: 1px solid #bbb; border-radius: 6px; }
.err { color: #b91c1c; margin: 0; font-size: .85rem; }
.ok { color: #166534; }
.nav { display: flex; justify-content: space-between; }
button { padding: .5rem 1.1rem; border-radius: 6px; border: 0; background: #2563eb; color: #fff; cursor: pointer; }
button:disabled { background: #aaa; cursor: not-allowed; }
</style>
