import { getOptions, WidgetName } from './options'

/** Stand-in for a slow API call: resolves with `data` after the widget's delay, or rejects when ?fail= names it. */
export async function fetchSimulated<T>(name: WidgetName, data: T): Promise<T> {
  const { delays, fail } = getOptions()
  await new Promise((r) => setTimeout(r, delays[name]))
  if (fail.has(name)) throw new Error(`${name} API returned 503`)
  return data
}
