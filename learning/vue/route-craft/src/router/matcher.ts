export interface RouteRecord { path: string; component: unknown; name?: string; meta?: Record<string, unknown> }
export interface Matched { record: RouteRecord; params: Record<string, string> }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** '/users/:id/posts/:pid' -> /^\/users\/(?<id>[^/]+)\/posts\/(?<pid>[^/]+)\/?$/ ; '*' matches anything (404 route). */
export function compile(pattern: string): { re: RegExp; keys: string[] } {
  if (!pattern.startsWith('/') && pattern !== '*') throw new Error(`route path must start with "/": ${pattern}`)
  if (pattern === '*') return { re: /^.*$/s, keys: [] }
  const keys: string[] = []
  const body = pattern.split('/').filter(Boolean).map((seg) => {
    if (seg.startsWith(':')) {
      const name = seg.slice(1)
      if (!/^[A-Za-z_]\w*$/.test(name)) throw new Error(`bad param name "${name}" in ${pattern}`)
      if (keys.includes(name)) throw new Error(`duplicate param "${name}" in ${pattern}`)
      keys.push(name)
      return `(?<${name}>[^/]+)`                      // one segment only: ":id" must not swallow "/"
    }
    return escapeRe(seg)                               // static text is literal, never regex syntax
  })
  return { re: new RegExp(`^/${body.join('/')}${body.length ? '/?' : ''}$`), keys }
}

export function safeDecode(s: string): string {
  try { return decodeURIComponent(s) } catch { return s }       // malformed %-escapes must not throw
}

export function createMatcher(records: RouteRecord[]) {
  const compiled = records.map((r) => ({ record: r, ...compile(r.path) }))
  return (path: string): Matched | null => {
    for (const c of compiled) {
      const m = c.re.exec(path)
      if (m) {
        const params: Record<string, string> = {}
        for (const k of c.keys) params[k] = safeDecode(m.groups![k])
        return { record: c.record, params }
      }
    }
    return null
  }
}

export function parseLocation(raw: string): { path: string; query: Record<string, string>; hash: string } {
  const u = new URL(raw, 'http://x.invalid')
  const query: Record<string, string> = {}
  u.searchParams.forEach((v, k) => { if (!(k in query)) query[k] = v })
  return { path: safeDecode(u.pathname).replace(/\/{2,}/g, '/'), query, hash: u.hash }
}

/** Only same-origin absolute paths are navigable: blocks "//evil.com", "https://evil.com", "javascript:". */
export function isInternalPath(p: unknown): p is string {
  return typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && !p.includes('\\') && !/[\u0000-\u001f]/.test(p)
}
