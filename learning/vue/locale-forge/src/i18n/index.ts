import { computed, reactive } from 'vue'
import { interpolate, resolveKey, resolvePlural, type Messages, type Params } from './core'

export type Loader = () => Promise<{ default: Messages } | Messages>

export interface I18nOptions {
  locale: string
  fallback?: string
  /** locale -> async loader (dynamic import). A locale with a loader is loaded on first use, not up front. */
  loaders?: Record<string, Loader>
  /** locale -> messages that are already in memory. */
  messages?: Record<string, Messages>
  onMissingKey?: (key: string, locale: string) => void
}

export function createI18n(opts: I18nOptions) {
  const state = reactive({
    locale: opts.locale,
    fallback: opts.fallback ?? 'en',
    messages: { ...(opts.messages ?? {}) } as Record<string, Messages>,
    loading: false,
  })
  const loaders = opts.loaders ?? {}
  const inflight = new Map<string, Promise<void>>()

  /** Load a locale once; concurrent callers share the same promise; a failed load can be retried. */
  function load(locale: string): Promise<void> {
    if (state.messages[locale]) return Promise.resolve()
    const loader = loaders[locale]
    if (!loader) return Promise.reject(new Error(`No messages or loader for locale "${locale}"`))
    let p = inflight.get(locale)
    if (!p) {
      p = loader()
        .then((m) => {
          state.messages[locale] = ('default' in m && typeof m.default === 'object' ? m.default : m) as Messages
        })
        .finally(() => inflight.delete(locale))
      inflight.set(locale, p)
    }
    return p
  }

  /** Switch locale. The UI keeps showing the OLD locale until the new one has loaded (no flash of raw keys). */
  async function setLocale(locale: string): Promise<void> {
    state.loading = true
    try {
      await load(locale)
      state.locale = locale
    } finally {
      state.loading = false
    }
  }

  function t(key: string, params: Params = {}): string {
    const count = typeof params.count === 'number' ? params.count : undefined
    for (const loc of state.locale === state.fallback ? [state.locale] : [state.locale, state.fallback]) {
      const msgs = state.messages[loc]
      const raw = count !== undefined ? resolvePlural(msgs, key, count, loc) : resolveKey(msgs, key)
      if (raw !== undefined) return interpolate(raw, params)
    }
    opts.onMissingKey?.(key, state.locale)
    return key
  }

  return {
    state,
    t,
    setLocale,
    load,
    locale: computed(() => state.locale),
    loading: computed(() => state.loading),
    available: computed(() => Object.keys({ ...loaders, ...state.messages })),
  }
}

export type I18n = ReturnType<typeof createI18n>

// ------------------------------------------------------------------ app-wide singleton + composable
let shared: I18n | undefined

export function installI18n(i18n: I18n): I18n {
  shared = i18n
  return i18n
}

export function useI18n(): I18n {
  if (!shared) throw new Error('useI18n() called before installI18n()')
  return shared
}
