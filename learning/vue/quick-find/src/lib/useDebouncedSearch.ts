import { onScopeDispose, ref, watch, type Ref } from 'vue'

export type SearchFn<T> = (query: string, signal: AbortSignal) => Promise<T[]>

export interface Options {
  delay?: number        // ms of silence before searching
  minLength?: number    // shorter queries clear the results instead of searching
  debounce?: boolean    // false + cancel:false + guard:false reproduces the naive bug (for the demo and tests)
  cancel?: boolean      // abort the previous in-flight request
  guard?: boolean       // ignore any response that is not for the latest request
}

/**
 * Typeahead state. Three separate defences against stale results, each switchable so you can see what it buys:
 *  1. debounce      : do not search on every keystroke
 *  2. cancel        : abort the previous request when a new one starts
 *  3. sequence guard: even if a response arrives anyway (fetch ignored the abort), drop it unless it is the latest
 */
export function useDebouncedSearch<T>(search: SearchFn<T>, opts: Options = {}) {
  const { delay = 300, minLength = 1, debounce = true, cancel = true, guard = true } = opts
  const query = ref('')
  const results = ref([]) as Ref<T[]>
  const loading = ref(false)
  const error = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | null = null
  let controller: AbortController | null = null
  let latest = 0

  function stop() {
    if (timer) { clearTimeout(timer); timer = null }
    if (controller) { controller.abort(); controller = null }
  }

  async function run(q: string) {
    if (cancel) controller?.abort()
    controller = new AbortController()
    const mine = controller
    const id = ++latest
    loading.value = true; error.value = null
    try {
      const data = await search(q, mine.signal)
      if (guard && id !== latest) return                 // a newer search exists: this answer is stale
      results.value = data
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return   // we cancelled it on purpose
      if (guard && id !== latest) return
      error.value = 'Search failed. Try again.'
      results.value = []
    } finally {
      if (id === latest) { loading.value = false; if (controller === mine) controller = null }
    }
  }

  watch(query, (q) => {
    if (timer) { clearTimeout(timer); timer = null }
    const trimmed = q.trim()
    if (trimmed.length < minLength) {                     // clearing the box must also kill any pending/in-flight search
      latest++; controller?.abort(); controller = null
      results.value = []; loading.value = false; error.value = null
      return
    }
    if (debounce) timer = setTimeout(() => { timer = null; void run(trimmed) }, delay)
    else void run(trimmed)
  })

  onScopeDispose(stop)
  return { query, results, loading, error, stop }
}
