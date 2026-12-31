export type Messages = { [key: string]: string | Messages }
export type Params = Record<string, string | number>

/** Walk "a.b.c" down a nested object. Returns undefined when any level is missing or the leaf is not a string. */
export function resolveKey(messages: Messages | undefined, path: string): string | undefined {
  if (!messages || !path) return undefined
  let cur: string | Messages | undefined = messages
  for (const part of path.split('.')) {
    if (cur === undefined || typeof cur === 'string' || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined
    cur = cur[part]
  }
  return typeof cur === 'string' ? cur : undefined
}

/** Replace {name} with params.name. Unknown placeholders are left as-is (and reported) rather than becoming "undefined". */
export function interpolate(template: string, params: Params = {}, onMissing?: (name: string) => void): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (Object.prototype.hasOwnProperty.call(params, name)) return String(params[name])
    onMissing?.(name)
    return whole
  })
}

/** CLDR plural category for a count in a locale (zero|one|two|few|many|other), via Intl.PluralRules. */
export function pluralCategory(locale: string, count: number): Intl.LDMLPluralRule {
  try {
    return new Intl.PluralRules(locale).select(count)
  } catch {
    return count === 1 ? 'one' : 'other' // unknown locale tag: degrade to the English rule
  }
}

/** Pick `${key}_${category}`, falling back to `${key}_other`, then to the bare key. */
export function resolvePlural(messages: Messages | undefined, key: string, count: number, locale: string): string | undefined {
  return (
    resolveKey(messages, `${key}_${pluralCategory(locale, count)}`) ??
    resolveKey(messages, `${key}_other`) ??
    resolveKey(messages, key)
  )
}
