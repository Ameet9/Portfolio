export interface Segment { text: string; match: boolean }

/** Split `text` into plain and matching pieces for a case-insensitive substring `query`.
 *  Returns data (not HTML) so templates can render <mark> without v-html, which keeps result text inert. */
export function highlight(text: string, query: string): Segment[] {
  const q = query.trim()
  if (!q) return [{ text, match: false }]
  const lower = text.toLowerCase(), needle = q.toLowerCase()
  const out: Segment[] = []
  let from = 0
  for (;;) {
    const i = lower.indexOf(needle, from)
    if (i === -1) break
    if (i > from) out.push({ text: text.slice(from, i), match: false })
    out.push({ text: text.slice(i, i + needle.length), match: true })
    from = i + needle.length
  }
  if (from < text.length) out.push({ text: text.slice(from), match: false })
  return out.length ? out : [{ text, match: false }]
}
