/** What survives a page reload. Browsers cannot persist a File, so a resume needs the user to pick the SAME file again;
 *  we recognise it by name + size + lastModified and reuse its uploadId. The server, not this record, says what arrived. */
export interface Session { uploadId: string; fileName: string; fileSize: number; lastModified: number; chunkSize: number }

const KEY = 'chunkup:session:v1'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const UPLOAD_ID = /^[A-Za-z0-9-]{8,64}$/

export function loadSession(store: Store | null = safe()): Session | null {
  try {
    const v: unknown = JSON.parse(store?.getItem(KEY) ?? 'null')
    if (typeof v !== 'object' || v === null) return null
    const s = v as Record<string, unknown>
    const ok = typeof s.uploadId === 'string' && UPLOAD_ID.test(s.uploadId) && typeof s.fileName === 'string' &&
      Number.isInteger(s.fileSize) && Number.isInteger(s.lastModified) && Number.isInteger(s.chunkSize) && (s.chunkSize as number) > 0
    return ok ? (v as Session) : null
  } catch { return null }
}

export function saveSession(s: Session, store: Store | null = safe()): void {
  try { store?.setItem(KEY, JSON.stringify(s)) } catch { /* quota or private mode: resume just won't survive a reload */ }
}

export function clearSession(store: Store | null = safe()): void {
  try { store?.removeItem(KEY) } catch { /* nothing to do */ }
}

export const matches = (s: Session | null, f: { name: string; size: number; lastModified: number }, chunkSize: number): s is Session =>
  !!s && s.fileName === f.name && s.fileSize === f.size && s.lastModified === f.lastModified && s.chunkSize === chunkSize

function safe(): Store | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}
