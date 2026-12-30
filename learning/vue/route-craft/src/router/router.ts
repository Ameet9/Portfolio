import { type App, type Component, computed, h, defineComponent, inject, shallowRef, type PropType } from 'vue'
import { createMatcher, isInternalPath, parseLocation, type Matched, type RouteRecord } from './matcher'

export interface Route { path: string; fullPath: string; params: Record<string, string>; query: Record<string, string>; hash: string; record: RouteRecord | null }
/** A guard returns true/undefined to continue, false to cancel, or a path string to redirect. */
export type Guard = (to: Route, from: Route) => boolean | string | void | Promise<boolean | string | void>
export const ROUTER_KEY = Symbol('route-craft')
const MAX_REDIRECTS = 10

export interface Router {
  current: Readonly<Route>
  push(path: string): Promise<boolean>
  replace(path: string): Promise<boolean>
  beforeEach(g: Guard): () => void
  install(app: App): void
  destroy(): void
}

export function createRouter(opts: { routes: RouteRecord[]; history?: History; location?: Pick<Location, 'pathname' | 'search' | 'hash'>; win?: Window }): Router {
  const win = opts.win ?? window
  const hist = opts.history ?? win.history
  const loc = opts.location ?? win.location
  const match = createMatcher(opts.routes)
  const guards: Guard[] = []

  const resolve = (raw: string): Route => {
    const { path, query, hash } = parseLocation(raw)
    const m: Matched | null = match(path)
    return { path, fullPath: raw, params: m?.params ?? {}, query, hash, record: m?.record ?? null }
  }
  const state = shallowRef<Route>(resolve(loc.pathname + loc.search + loc.hash))
  let navId = 0

  async function runGuards(to: Route, from: Route): Promise<boolean | string> {
    for (const g of [...guards]) {
      const r = await g(to, from)
      if (r === false) return false
      if (typeof r === 'string') return r
    }
    return true
  }

  async function navigate(raw: string, mode: 'push' | 'replace' | 'pop', depth = 0): Promise<boolean> {
    if (!isInternalPath(raw)) throw new Error(`refusing to navigate to non-internal path: ${String(raw).slice(0, 40)}`)
    if (depth > MAX_REDIRECTS) throw new Error('too many redirects (guard loop?)')
    const id = ++navId                                        // a newer navigation supersedes this one
    const to = resolve(raw), from = state.value
    const verdict = await runGuards(to, from)
    if (id !== navId) return false                            // superseded while a guard was awaiting
    if (verdict === false) {
      if (mode === 'pop') hist.pushState({}, '', from.fullPath)    // browser already moved the URL: put it back
      return false
    }
    if (typeof verdict === 'string') return navigate(verdict, mode === 'pop' ? 'replace' : mode, depth + 1)
    if (mode === 'push') hist.pushState({}, '', raw)          // pushState does NOT fire popstate, so we must sync state ourselves
    else if (mode === 'replace') hist.replaceState({}, '', raw)
    state.value = to
    return true
  }

  const onPop = () => { void navigate(loc.pathname + loc.search + loc.hash, 'pop').catch(() => {}) }
  win.addEventListener('popstate', onPop)

  const router: Router = {
    get current() { return state.value },
    push: (p) => navigate(p, 'push'),
    replace: (p) => navigate(p, 'replace'),
    beforeEach(g) { guards.push(g); return () => { const i = guards.indexOf(g); if (i >= 0) guards.splice(i, 1) } },
    install(app) {
      app.provide(ROUTER_KEY, router)
      app.component('RouterView', RouterView)
      app.component('RouterLink', RouterLink)
    },
    destroy() { win.removeEventListener('popstate', onPop) },
  }
  Object.defineProperty(router, '_state', { value: state })
  return router
}

export function useRouter(): Router {
  const r = inject<Router | null>(ROUTER_KEY, null)
  if (!r) throw new Error('useRouter() called without app.use(router)')
  return r
}
const stateOf = (r: Router) => (r as unknown as { _state: { value: Route } })._state

export const RouterView = defineComponent({
  name: 'RouterView',
  setup() {
    const router = useRouter()
    const route = computed(() => stateOf(router).value)
    return () => {
      const rec = route.value.record
      return rec ? h(rec.component as Component, { ...route.value.params, route: route.value }) : h('p', { class: 'not-found' }, 'Not found')
    }
  },
})

export const RouterLink = defineComponent({
  name: 'RouterLink',
  props: { to: { type: String as PropType<string>, required: true }, replace: Boolean },
  setup(props, { slots }) {
    const router = useRouter()
    const onClick = (e: MouseEvent) => {
      // let the browser handle new-tab / download / modified clicks
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      void (props.replace ? router.replace(props.to) : router.push(props.to)).catch(() => {})
    }
    const active = computed(() => stateOf(router).value.path === parseLocation(props.to).path)
    return () => h('a', { href: props.to, onClick, class: { active: active.value }, 'aria-current': active.value ? 'page' : undefined }, slots.default?.())
  },
})
