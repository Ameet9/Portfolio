import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { compile, createMatcher, isInternalPath, parseLocation, safeDecode } from './router/matcher'
import { createRouter, RouterLink, RouterView, ROUTER_KEY, useRouter } from './router/router'
import { About, Admin, Home, Login, UserProfile } from './pages/pages'
import { routes } from './routes'

const R = (path: string) => ({ path, component: Home })

describe('matcher', () => {
  it('extracts params and ignores a trailing slash', () => {
    const m = createMatcher([R('/users/:id'), R('/')])
    expect(m('/users/42')?.params).toEqual({ id: '42' })
    expect(m('/users/42/')?.params).toEqual({ id: '42' })
    expect(m('/')?.record.path).toBe('/')
  })
  it(':id matches exactly one segment', () => {
    const m = createMatcher([R('/users/:id')])
    expect(m('/users/1/2')).toBeNull(); expect(m('/users/')).toBeNull(); expect(m('/users')).toBeNull()
  })
  it('multiple params and first match wins', () => {
    const m = createMatcher([R('/a/:x/b/:y'), R('/a/:x/b/:y')])
    expect(m('/a/1/b/2')?.params).toEqual({ x: '1', y: '2' })
  })
  it('static segments are literal, not regex', () => {
    const m = createMatcher([R('/a.b+c/(x)')])
    expect(m('/a.b+c/(x)')).not.toBeNull(); expect(m('/aXb+c/(x)')).toBeNull(); expect(m('/a.bbc/(x)')).toBeNull()
  })
  it('wildcard * is the catch-all', () => {
    const m = createMatcher([R('/a'), R('*')])
    expect(m('/zzz/yyy')?.record.path).toBe('*'); expect(m('/a')?.record.path).toBe('/a')
  })
  it('decodes params and survives malformed escapes', () => {
    const m = createMatcher([R('/u/:n')])
    expect(m('/u/a%20b')?.params.n).toBe('a b'); expect(m('/u/%E0%A4%A')?.params.n).toBe('%E0%A4%A')
    expect(safeDecode('%')).toBe('%')
  })
  it('rejects bad route definitions', () => {
    expect(() => compile('users')).toThrow(); expect(() => compile('/a/:1x')).toThrow(); expect(() => compile('/a/:x/:x')).toThrow()
  })
  it('parseLocation splits path, query and hash and collapses //', () => {
    expect(parseLocation('/a//b?x=1&x=2&y=%20#top')).toEqual({ path: '/a/b', query: { x: '1', y: ' ' }, hash: '#top' })
  })
  it('isInternalPath blocks open redirects', () => {
    for (const bad of ['//evil.com', 'https://evil.com', 'javascript:alert(1)', '/\\evil', '/a\nb', '', 5, null]) expect(isInternalPath(bad)).toBe(false)
    for (const ok of ['/', '/a/b?x=1#h']) expect(isInternalPath(ok)).toBe(true)
  })
})

function setup(initial = '/') {
  window.history.replaceState({}, '', initial)
  const router = createRouter({ routes })
  const app = mount(defineComponent({ render: () => h('div', [h(RouterLink, { to: '/about' }, () => 'go'), h(RouterLink, { to: '/users/7' }, () => 'u7'), h(RouterView)]) }),
    { global: { provide: { [ROUTER_KEY as symbol]: router }, components: {} } })
  return { router, app }
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await nextTick() }

describe('router', () => {
  let router: ReturnType<typeof createRouter>
  afterEach(() => router?.destroy())

  it('renders the matching page, passes params as props, and shows Not found for unknown paths', async () => {
    const s = setup('/users/9'); router = s.router
    expect(s.app.find('.UserProfile').text()).toBe('User 9')
    await router.push('/nope'); await flush()
    expect(s.app.find('.not-found').exists()).toBe(true)
  })

  it('push changes the URL WITHOUT a page reload and WITHOUT firing popstate, yet the view updates', async () => {
    const s = setup('/'); router = s.router
    const pop = vi.fn(); window.addEventListener('popstate', pop)
    await router.push('/about'); await flush()
    expect(window.location.pathname).toBe('/about'); expect(s.app.find('.About').exists()).toBe(true)
    expect(pop).not.toHaveBeenCalled()                     // proof that we must sync state manually after pushState
    window.removeEventListener('popstate', pop)
  })

  it('without the manual state sync the UI would go stale (what the previous test guards)', async () => {
    const s = setup('/'); router = s.router
    window.history.pushState({}, '', '/about')              // a bare pushState, like a naive router would do
    await flush()
    expect(s.app.find('.Home').exists()).toBe(true)         // still Home: the browser API alone does not update our state
  })

  it('back/forward (popstate) updates the view', async () => {
    const s = setup('/'); router = s.router
    await router.push('/about'); await router.push('/users/3'); await flush()
    window.history.back(); await new Promise((r) => setTimeout(r, 30)); await flush()
    expect(router.current.path).toBe('/about'); expect(s.app.find('.About').exists()).toBe(true)
  })

  it('a guard can redirect to /login and the redirect REPLACES nothing it should not', async () => {
    const s = setup('/'); router = s.router
    let loggedIn = false
    router.beforeEach((to) => (to.record?.meta?.requiresAuth && !loggedIn ? '/login' : true))
    await router.push('/admin'); await flush()
    expect(router.current.path).toBe('/login'); expect(s.app.find('.Login').exists()).toBe(true)
    loggedIn = true
    await router.push('/admin'); await flush()
    expect(s.app.find('.Admin').exists()).toBe(true)
  })

  it('a guard returning false cancels navigation and leaves URL and view alone', async () => {
    const s = setup('/about'); router = s.router
    router.beforeEach(() => false)
    expect(await router.push('/')).toBe(false)
    expect(window.location.pathname).toBe('/about'); expect(router.current.path).toBe('/about')
  })

  it('a cancelled back-button navigation restores the URL', async () => {
    const s = setup('/'); router = s.router
    await router.push('/about'); await router.push('/users/1')
    const off = router.beforeEach((to) => (to.path === '/about' ? false : true))
    window.history.back(); await new Promise((r) => setTimeout(r, 40)); await flush()
    expect(router.current.path).toBe('/users/1'); expect(window.location.pathname).toBe('/users/1')
    off()
  })

  it('async guards are awaited and a newer navigation supersedes a slower older one', async () => {
    const s = setup('/'); router = s.router
    router.beforeEach(async (to) => { if (to.path === '/about') await new Promise((r) => setTimeout(r, 40)) })
    const slow = router.push('/about')
    const fast = router.push('/users/5')
    expect(await fast).toBe(true); expect(await slow).toBe(false)
    expect(router.current.path).toBe('/users/5')
  })

  it('a redirect loop is stopped', async () => {
    const s = setup('/'); router = s.router
    router.beforeEach((to) => (to.path === '/a' ? '/b' : to.path === '/b' ? '/a' : true))
    await expect(router.push('/a')).rejects.toThrow(/too many redirects/)
  })

  it('refuses open redirects from push and from guards', async () => {
    const s = setup('/'); router = s.router
    await expect(router.push('//evil.com')).rejects.toThrow(/non-internal/)
    router.beforeEach((to) => (to.path === '/x' ? 'https://evil.com' : true))
    await expect(router.push('/x')).rejects.toThrow(/non-internal/)
    expect(window.location.hostname).not.toBe('evil.com')
  })

  it('query and hash are parsed onto the route', async () => {
    const s = setup('/'); router = s.router
    await router.push('/users/2?tab=posts#bio')
    expect(router.current.query).toEqual({ tab: 'posts' }); expect(router.current.hash).toBe('#bio'); expect(router.current.params).toEqual({ id: '2' })
  })

  it('removing a guard works', async () => {
    const s = setup('/'); router = s.router
    const off = router.beforeEach(() => false); off()
    expect(await router.push('/about')).toBe(true)
  })

  it('RouterLink navigates on a plain click without reloading, but leaves ctrl/meta/middle clicks to the browser', async () => {
    const s = setup('/'); router = s.router
    const a = s.app.findAll('a')[0]
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    a.element.dispatchEvent(plain); await flush()
    expect(plain.defaultPrevented).toBe(true); expect(router.current.path).toBe('/about')
    const ctrl = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true })
    s.app.findAll('a')[1].element.dispatchEvent(ctrl); await flush()
    expect(ctrl.defaultPrevented).toBe(false); expect(router.current.path).toBe('/about')
  })

  it('RouterLink marks the active link', async () => {
    const s = setup('/about'); router = s.router
    expect(s.app.findAll('a')[0].classes()).toContain('active'); expect(s.app.findAll('a')[1].classes()).not.toContain('active')
    expect(s.app.findAll('a')[0].attributes('aria-current')).toBe('page')
  })

  it('destroy removes the popstate listener; useRouter without install throws', async () => {
    const s = setup('/'); const spy = vi.spyOn(window, 'removeEventListener'); s.router.destroy()
    expect(spy).toHaveBeenCalledWith('popstate', expect.any(Function)); spy.mockRestore()
    expect(() => mount(defineComponent({ setup() { useRouter(); return () => null } }))).toThrow(/without app.use/)
    router = s.router
  })

  it('installs as a Vue plugin (RouterView/RouterLink registered globally)', () => {
    window.history.replaceState({}, '', '/about')
    router = createRouter({ routes })
    const el = document.createElement('div')
    const app = createApp({ template: '<RouterView/>' }); void About; void Admin; void Login; void UserProfile
    router.install(app); expect(app._context.components.RouterView).toBeDefined(); expect(app._context.components.RouterLink).toBeDefined(); void el
  })
})
