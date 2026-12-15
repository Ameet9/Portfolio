const TAKEN = new Set(['alex', 'admin', 'root', 'ameet'])

/** Fake "is this username free?" call. Shorter input is deliberately SLOWER, so typing "al" then
 *  "alex" makes the stale "al" response arrive last, the exact race the hook must survive. */
export function checkUsername(name: string, signal: AbortSignal): Promise<string | null> {
  const delay = Math.max(50, 900 - name.length * 200)
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(TAKEN.has(name.toLowerCase()) ? 'Username is taken' : null), delay)
    signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')) })
  })
}
