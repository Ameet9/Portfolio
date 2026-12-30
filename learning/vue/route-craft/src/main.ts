import { createApp } from 'vue'
import App from './App.vue'
import { isLoggedIn } from './auth'
import { createRouter } from './router/router'
import { routes } from './routes'

const router = createRouter({ routes })
router.beforeEach((to) => (to.record?.meta?.requiresAuth && !isLoggedIn.value ? '/login' : true))
createApp(App).use({ install: (app) => router.install(app) }).mount('#app')
