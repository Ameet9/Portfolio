/** True when every word of the query appears somewhere in the given texts (case-insensitive). */
export function matchesQuery(query: string, texts: string[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = texts.join('\n').toLowerCase();
  return words.every((word) => haystack.includes(word));
}
