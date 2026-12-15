<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { formatCents, Product, totalCents } from '../lib/cart'
import { browserDeps, useCartSync } from '../lib/useCartSync'

const products: Product[] = [
  { id: 'kb', name: 'Mechanical keyboard', priceCents: 8900 },
  { id: 'ms', name: 'Wireless mouse', priceCents: 3450 },
  { id: 'mn', name: 'Monitor stand', priceCents: 2999 },
  { id: 'hd', name: 'USB-C hub', priceCents: 4500 },
]

const cart = useCartSync(browserDeps())
onBeforeUnmount(cart.close)

const total = computed(() => totalCents(cart.state.items))

const flash = ref(false)
let timer: number | undefined
watch(cart.lastRemoteAt, () => {
  flash.value = true
  clearTimeout(timer)
  timer = window.setTimeout(() => (flash.value = false), 1800)
})
</script>

<template>
  <main>
    <h1>Synced Cart</h1>
    <p class="hint">Open this page in a second tab and edit the cart in either one.</p>
    <p class="sync" :class="{ on: flash }" role="status">{{ flash ? 'Updated from another tab' : 'Up to date' }}</p>

    <section>
      <h2>Products</h2>
      <ul>
        <li v-for="p in products" :key="p.id">
          <span>{{ p.name }} <small>{{ formatCents(p.priceCents) }}</small></span>
          <button @click="cart.add(p)">Add to cart</button>
        </li>
      </ul>
    </section>

    <section>
      <h2>Cart</h2>
      <p v-if="!cart.state.items.length">Empty.</p>
      <ul v-else>
        <li v-for="i in cart.state.items" :key="i.id">
          <span>{{ i.name }}</span>
          <span class="qty">
            <button :aria-label="`Decrease ${i.name}`" @click="cart.setQty(i.id, i.qty - 1)">-</button>
            {{ i.qty }}
            <button :aria-label="`Increase ${i.name}`" @click="cart.setQty(i.id, i.qty + 1)">+</button>
          </span>
          <span>{{ formatCents(i.priceCents * i.qty) }}</span>
          <button :aria-label="`Remove ${i.name}`" @click="cart.remove(i.id)">x</button>
        </li>
      </ul>
      <p class="total">Total: <strong>{{ formatCents(total) }}</strong></p>
    </section>
  </main>
</template>

<style>
body { font-family: system-ui, sans-serif; margin: 0; background: #f6f7f9; color: #1c2430; }
main { max-width: 560px; margin: 2rem auto; padding: 0 1rem; }
section { background: #fff; border: 1px solid #dde1e7; border-radius: 8px; padding: 0.5rem 1rem 1rem; margin-top: 1rem; }
ul { list-style: none; padding: 0; margin: 0; }
li { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.4rem 0; border-bottom: 1px solid #eef0f3; }
button { cursor: pointer; border: 1px solid #b8c0cc; background: #fff; border-radius: 4px; padding: 0.2rem 0.6rem; }
button:focus-visible { outline: 2px solid #2459d6; outline-offset: 2px; }
.hint { color: #5a6578; }
.sync { display: inline-block; padding: 0.15rem 0.6rem; border-radius: 999px; background: #e8ebf0; color: #3c4658; font-size: 0.85rem; transition: background 0.3s; }
.sync.on { background: #cfeedd; color: #14532d; }
.total { text-align: right; }
</style>
