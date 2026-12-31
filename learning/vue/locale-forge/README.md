# LocaleForge — a mini i18n library for Vue 3

Hand-rolled instead of `vue-i18n`: nested JSON locale files, `{param}` interpolation, plural categories, fallback chain, lazy-loaded locales, a reactive `useI18n()`.

```ts
const i18n = installI18n(createI18n({ locale: 'en', fallback: 'en', loaders: { en: () => import('./locales/en.json'), hi: () => import('./locales/hi.json') } }))
const { t, locale, setLocale, loading } = useI18n()
t('greeting.hello', { name: 'Ameet' })   // "Hello, Ameet!"
t('cart.item', { count: 3 })             // "3 items"  (key cart.item_one / cart.item_other)
```

* `resolveKey` (own-property walk, so `constructor.name` can't leak "Object"), `interpolate` (unknown placeholders stay as `{x}` and are reported; inserted values are never re-interpolated; `$&` in values is safe), `resolvePlural`.
* **Pluralisation uses `Intl.PluralRules`, not `count === 1`** (the plan's simple rule). Consequence worth knowing: in Hindi `0` and `1` are both "one" (`0 वस्तु`), in Russian 3 is "few" and 5 "many". Message files supply `_one/_few/_many/_other`; missing categories fall back to `_other`, then the bare key.
* Lookup order: current locale → fallback locale (using *that* locale's plural rule) → raw key (+ `onMissingKey` hook).
* `setLocale` is async: the UI keeps showing the old locale until the new one is loaded (no flash of raw keys), `loading` is exposed, concurrent loads are shared, a failed load rejects, leaves the locale unchanged and can be retried.
* `vite build` splits `en` and `hi` into separate ~0.25 kB chunks, so locale files are not in the initial bundle.
* Singleton: `installI18n` / `useI18n` (plain module-level reactive store). `createI18n` is the factory, so tests get isolated instances.

## Verification
27 vitest tests (core helpers, prototype-pollution-ish lookups, plural rules for en/hi/ru, fallback, lazy loading incl. failure + retry, a mounted component that re-renders on locale switch and count change, and locale-file hygiene: no orphan keys in `hi`, identical placeholders). `vue-tsc` + `vite build` pass. 16 hand-made mutants: 15 caught first time; the survivor (own-property check) was killed by the `constructor.name` test.
**Not verified:** the demo `App.vue` was type-checked and built but not opened in a browser by me; no SSR; `Intl.PluralRules` output depends on the runtime's ICU data (tests ran on Node's); ordinal plurals, number/date formatting, rich-text/HTML in messages are out of scope. Interpolated values are inserted as text; with `v-html` you would need to escape them yourself.
