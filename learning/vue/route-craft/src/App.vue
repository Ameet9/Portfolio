<script setup lang="ts">
import { isLoggedIn } from './auth'
</script>
<template>
  <nav>
    <RouterLink to="/">Home</RouterLink> |
    <RouterLink to="/about">About</RouterLink> |
    <RouterLink to="/users/42">User 42</RouterLink> |
    <RouterLink to="/admin">Admin (guarded)</RouterLink>
    <label style="margin-left:1rem"><input type="checkbox" v-model="isLoggedIn" /> logged in</label>
  </nav>
  <RouterView />
</template>
<style>
nav a.active { font-weight: bold }
body { font-family: system-ui, sans-serif; margin: 2rem }
</style>
