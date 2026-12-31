import { describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { interpolate, pluralCategory, resolveKey, resolvePlural, type Messages } from './i18n/core'
import { createI18n, installI18n, useI18n } from './i18n'
import en from './i18n/locales/en.json'
import hi from './i18n/locales/hi.json'

describe('resolveKey', () => {
  const m: Messages = { a: { b: { c: 'deep' }, s: 'str' }, top: 'T', 'x.y': 'literal dot' }
  it('walks nested paths', () => {
    expect(resolveKey(m, 'a.b.c')).toBe('deep')
    expect(resolveKey(m, 'top')).toBe('T')
  })
  it('returns undefined for missing levels, non-leaf nodes, empty path and undefined messages', () => {
    expect(resolveKey(m, 'a.zzz')).toBeUndefined()
    expect(resolveKey(m, 'a.b')).toBeUndefined() // object, not a string
    expect(resolveKey(m, 'a.s.deeper')).toBeUndefined() // walking past a string leaf
    expect(resolveKey(m, '')).toBeUndefined()
    expect(resolveKey(undefined, 'a')).toBeUndefined()
  })
  it('does not leak prototype properties', () => {
    expect(resolveKey(m, 'constructor')).toBeUndefined()
    expect(resolveKey(m, '__proto__.polluted')).toBeUndefined()
    expect(resolveKey(m, 'a.toString')).toBeUndefined()
    expect(resolveKey(m, 'constructor.name')).toBeUndefined() // would be the string "Object" via the prototype chain
  })
})

describe('interpolate', () => {
  it('fills placeholders, repeats, numbers (including 0)', () => {
    expect(interpolate('Hi {name}, {name}!', { name: 'A' })).toBe('Hi A, A!')
    expect(interpolate('{count} items', { count: 0 })).toBe('0 items')
  })
  it('leaves unknown placeholders intact and reports them', () => {
    const miss = vi.fn()
    expect(interpolate('Hi {name} {x}', { name: 'A' }, miss)).toBe('Hi A {x}')
    expect(miss).toHaveBeenCalledWith('x')
  })
  it('does not re-interpolate inserted values (no template injection)', () => {
    expect(interpolate('Hi {name}', { name: '{secret}', secret: 'LEAK' })).toBe('Hi {secret}')
  })
  it('is not fooled by $-patterns in values', () => {
    expect(interpolate('{a}', { a: "$& $1 $'" })).toBe("$& $1 $'")
  })
  it('does not read inherited properties', () => {
    expect(interpolate('{toString}', {})).toBe('{toString}')
  })
})

describe('plural rules', () => {
  it('English: one vs other (0 is "other")', () => {
    expect(pluralCategory('en', 1)).toBe('one')
    expect(pluralCategory('en', 0)).toBe('other')
    expect(pluralCategory('en', 3)).toBe('other')
  })
  it('Hindi: 0 AND 1 are "one" (so count===1 is the wrong rule)', () => {
    expect(pluralCategory('hi', 0)).toBe('one')
    expect(pluralCategory('hi', 1)).toBe('one')
    expect(pluralCategory('hi', 2)).toBe('other')
  })
  it('Russian has few/many (why a single if/else cannot work)', () => {
    expect(pluralCategory('ru', 1)).toBe('one')
    expect(pluralCategory('ru', 3)).toBe('few')
    expect(pluralCategory('ru', 5)).toBe('many')
    expect(pluralCategory('ru', 21)).toBe('one')
  })
  it('bogus locale tag degrades to the English rule instead of throwing', () => {
    expect(pluralCategory('not a locale!!', 1)).toBe('one')
    expect(pluralCategory('not a locale!!', 5)).toBe('other')
  })
  it('resolvePlural falls back category -> _other -> bare key', () => {
    const ru: Messages = { n_one: '{count} файл', n_few: '{count} файла', n_other: '{count} файлов' }
    expect(resolvePlural(ru, 'n', 3, 'ru')).toBe('{count} файла')
    expect(resolvePlural(ru, 'n', 5, 'ru')).toBe('{count} файлов') // "many" absent -> other
    expect(resolvePlural({ k: 'plain' }, 'k', 2, 'en')).toBe('plain')
  })
})

describe('createI18n.t', () => {
  const make = (extra = {}) => createI18n({ locale: 'en', messages: { en: en as Messages, hi: hi as Messages }, ...extra })

  it('translates, interpolates and pluralises', () => {
    const i = make()
    expect(i.t('greeting.hello', { name: 'Ameet' })).toBe('Hello, Ameet!')
    expect(i.t('cart.item', { count: 1 })).toBe('1 item')
    expect(i.t('cart.item', { count: 3 })).toBe('3 items')
    expect(i.t('cart.item', { count: 0 })).toBe('0 items')
  })
  it('falls back to the fallback locale, then to the raw key, and reports missing keys', () => {
    const onMissingKey = vi.fn()
    const i = make({ onMissingKey })
    i.state.locale = 'hi'
    expect(i.t('only_en')).toBe('Only in English')
    expect(onMissingKey).not.toHaveBeenCalled()
    expect(i.t('nope.nothing')).toBe('nope.nothing')
    expect(onMissingKey).toHaveBeenCalledWith('nope.nothing', 'hi')
  })
  it('uses the locale\'s OWN plural rule, including for fallback-locale strings', () => {
    const i = make()
    i.state.locale = 'hi'
    expect(i.t('cart.item', { count: 0 })).toBe('0 वस्तु') // Hindi: 0 is "one"
    expect(i.t('cart.item', { count: 2 })).toBe('2 वस्तुएँ')
  })
  it('a non-numeric count param does not trigger pluralisation', () => {
    expect(make().t('cart.title', { count: '5' })).toBe('Your cart')
  })
  it('no fallback loop when locale === fallback and the key is missing', () => {
    const onMissingKey = vi.fn()
    make({ onMissingKey }).t('zzz')
    expect(onMissingKey).toHaveBeenCalledTimes(1)
  })
})

describe('lazy loading', () => {
  it('loads a locale only when first switched to, once, and shares concurrent loads', async () => {
    const hiLoader = vi.fn(async () => ({ default: hi as Messages }))
    const i = createI18n({ locale: 'en', messages: { en: en as Messages }, loaders: { hi: hiLoader } })
    expect(hiLoader).not.toHaveBeenCalled()
    await Promise.all([i.setLocale('hi'), i.setLocale('hi')])
    expect(hiLoader).toHaveBeenCalledTimes(1)
    await i.setLocale('en'); await i.setLocale('hi')
    expect(hiLoader).toHaveBeenCalledTimes(1)
    expect(i.t('greeting.bye')).toBe('अलविदा')
  })
  it('keeps showing the old locale while the new one loads, and exposes loading', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const i = createI18n({ locale: 'en', messages: { en: en as Messages }, loaders: { hi: async () => (await gate, { default: hi as Messages }) } })
    const p = i.setLocale('hi')
    expect(i.loading.value).toBe(true)
    expect(i.locale.value).toBe('en')
    expect(i.t('greeting.bye')).toBe('Goodbye')
    release(); await p
    expect(i.loading.value).toBe(false)
    expect(i.locale.value).toBe('hi')
  })
  it('a failing loader rejects, leaves the locale unchanged, resets loading, and can be retried', async () => {
    let fail = true
    const i = createI18n({ locale: 'en', messages: { en: en as Messages }, loaders: { hi: async () => { if (fail) throw new Error('network'); return { default: hi as Messages } } } })
    await expect(i.setLocale('hi')).rejects.toThrow('network')
    expect(i.locale.value).toBe('en'); expect(i.loading.value).toBe(false)
    fail = false
    await i.setLocale('hi')
    expect(i.locale.value).toBe('hi')
  })
  it('unknown locale rejects with a clear error', async () => {
    await expect(createI18n({ locale: 'en', messages: { en } }).setLocale('xx')).rejects.toThrow(/xx/)
  })
  it('accepts a loader that returns the bare object (no default export)', async () => {
    const i = createI18n({ locale: 'en', messages: { en: en as Messages }, loaders: { hi: async () => hi as Messages } })
    await i.setLocale('hi'); expect(i.t('greeting.bye')).toBe('अलविदा')
  })
})

describe('reactivity in components', () => {
  it('switching locale re-renders text with no remount; plural updates with count', async () => {
    const i = installI18n(createI18n({ locale: 'en', messages: { en: en as Messages }, loaders: { hi: async () => ({ default: hi as Messages }) } }))
    const Comp = defineComponent({
      props: { count: { type: Number, default: 1 } },
      setup(props) {
        const { t } = useI18n()
        return () => h('div', [h('p', { id: 'hello' }, t('greeting.hello', { name: 'A' })), h('p', { id: 'n' }, t('cart.item', { count: props.count }))])
      },
    })
    const w = mount(Comp)
    expect(w.get('#hello').text()).toBe('Hello, A!')
    expect(w.get('#n').text()).toBe('1 item')
    await i.setLocale('hi'); await nextTick()
    expect(w.get('#hello').text()).toBe('नमस्ते, A!')
    expect(w.get('#n').text()).toBe('1 वस्तु')
    await w.setProps({ count: 3 })
    expect(w.get('#n').text()).toBe('3 वस्तुएँ')
    await i.setLocale('en'); await flushPromises()
    expect(w.get('#n').text()).toBe('3 items')
  })
  it('useI18n before install throws a helpful error', async () => {
    vi.resetModules()
    const fresh = await import('./i18n')
    expect(() => fresh.useI18n()).toThrow(/installI18n/)
  })
})

describe('locale files', () => {
  const flat = (o: Messages, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [p + k] : flat(v, p + k + '.')))
  it('hi has no keys that en lacks (typos / orphaned translations)', () => {
    const enKeys = new Set(flat(en as Messages))
    expect(flat(hi as Messages).filter((k) => !enKeys.has(k))).toEqual([])
  })
  it('placeholders match between en and hi for every shared key', () => {
    const ph = (s: string) => (s.match(/\{(\w+)\}/g) ?? []).sort().join()
    for (const k of flat(hi as Messages)) {
      expect(ph(resolveKey(hi as Messages, k)!), k).toBe(ph(resolveKey(en as Messages, k)!))
    }
  })
})
