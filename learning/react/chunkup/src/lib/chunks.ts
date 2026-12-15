export const DEFAULT_CHUNK_SIZE = 1024 * 1024        // 1 MiB
export const MAX_CHUNKS = 10_000                      // the server's limit; refuse earlier, with a clear message

export function chunkCount(fileSize: number, chunkSize: number): number {
  if (!Number.isInteger(fileSize) || fileSize < 0) throw new RangeError('fileSize must be a non-negative integer')
  if (!Number.isInteger(chunkSize) || chunkSize < 1) throw new RangeError('chunkSize must be a positive integer')
  return Math.max(1, Math.ceil(fileSize / chunkSize))   // an empty file is still one (empty) chunk, so there is something to complete
}

export function sliceChunk(file: Blob, index: number, chunkSize: number): Blob {
  const total = chunkCount(file.size, chunkSize)
  if (!Number.isInteger(index) || index < 0 || index >= total) throw new RangeError(`chunk ${index} out of range 0..${total - 1}`)
  return file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize))
}
