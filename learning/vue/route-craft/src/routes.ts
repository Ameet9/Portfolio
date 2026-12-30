import { Admin, About, Home, Login, UserProfile } from './pages/pages'
import type { RouteRecord } from './router/matcher'

export const routes: RouteRecord[] = [
  { path: '/', component: Home },
  { path: '/about', component: About },
  { path: '/users/:id', component: UserProfile },
  { path: '/admin', component: Admin, meta: { requiresAuth: true } },
  { path: '/login', component: Login },
]
