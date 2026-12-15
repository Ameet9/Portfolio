import { HttpError } from './retry'

export interface UploadApi {
  uploadChunk(uploadId: string, index: number, data: Blob, signal?: AbortSignal): Promise<void>
  received(uploadId: string, signal?: AbortSignal): Promise<number[]>
  complete(uploadId: string, totalChunks: number, fileSize: number, signal?: AbortSignal): Promise<{ size: number; sha256: string }>
}

async function check(res: Response): Promise<Response> {
  if (!res.ok) throw new HttpError(res.status, `${res.status} ${res.statusText}`.trim())
  return res
}

export function httpApi(base = ''): UploadApi {
  const u = (id: string) => `${base}/upload/${encodeURIComponent(id)}`
  return {
    async uploadChunk(id, index, data, signal) {
      await check(await fetch(`${u(id)}/chunks/${index}`, { method: 'PUT', body: data, signal,
                                                            headers: { 'Content-Type': 'application/octet-stream' } }))
    },
    async received(id, signal) {
      const body = (await (await check(await fetch(`${u(id)}/status`, { signal }))).json()) as { received: unknown }
      if (!Array.isArray(body.received) || !body.received.every((n) => Number.isInteger(n))) throw new Error('bad status response')
      return body.received as number[]
    },
    async complete(id, totalChunks, fileSize, signal) {
      const res = await check(await fetch(`${u(id)}/complete`, { method: 'POST', signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ total_chunks: totalChunks, file_size: fileSize }) }))
      return (await res.json()) as { size: number; sha256: string }
    },
  }
}
