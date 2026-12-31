import { createApp } from 'vue'
import App from './App.vue'
import { createI18n, installI18n } from './i18n'

// Lazy: only the locales the user actually switches to are fetched (each becomes its own chunk in the build).
const i18n = installI18n(
  createI18n({
    locale: 'en',
    fallback: 'en',
    loaders: {
      en: () => import('./i18n/locales/en.json'),
      hi: () => import('./i18n/locales/hi.json'),
    },
  }),
)
i18n.setLocale('en').then(() => createApp(App).mount('#app'))
