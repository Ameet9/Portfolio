// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
// @ts-expect-error plain .mjs module
import { createCursorServer, makeLimiter, parseClientMessage, sanitizeName } from './server.mjs'

let server: Awaited<ReturnType<typeof createCursorServer>> | null = null
afterEach(async () => { await server?.close(); server = null })

const open = (port: number, origin?: string) => new Promise<{ ws: WebSocket; frames: any[] }>((res, rej) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`, origin ? { origin } : undefined)
  const frames: any[] = []
  ws.on('message', (d) => frames.push(JSON.parse(d.toString())))
  ws.on('open', () => res({ ws, frames })); ws.on('error', rej)
})
const until = async (cond: () => boolean, ms = 2000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)) } }

describe('message validation', () => {
  it('accepts and clamps moves; rejects junk', () => {
    expect(parseClientMessage('{"type":"move","x":5,"y":-3}')).toEqual({ type: 'move', x: 1, y: 0 })
    for (const bad of ['x', '{"type":"move","x":"1","y":0}', '{"type":"move","x":null,"y":0}', '{"type":"move","x":1e999,"y":0}', '{"type":"zzz"}', '[]', 'null'])
      expect(parseClientMessage(bad)).toBeNull()
  })
  it('sanitizes names', () => {
    expect(sanitizeName('  <b>Ada\n</b>  ')).toBe('bAda/b')
    expect(sanitizeName('x'.repeat(100))).toHaveLength(20)
    expect(sanitizeName('   ')).toBeNull(); expect(sanitizeName(5)).toBeNull()
  })
  it('limiter allows a burst then throttles, and refills', () => {
    let t = 0; const ok = makeLimiter(10, () => t)
    const burst = Array.from({ length: 30 }, () => ok()).filter(Boolean).length
    expect(burst).toBe(10)
    t += 500; expect(Array.from({ length: 30 }, () => ok()).filter(Boolean).length).toBe(5)
  })
})

describe('relay server', () => {
  it('tells newcomers who is here, announces joins, relays moves to others only, announces leaves', async () => {
    server = createCursorServer({ port: 0 }); await server.ready
    const a = await open(server.port); await until(() => a.frames.length >= 1)
    expect(a.frames[0]).toMatchObject({ type: 'hello', peers: [] })
    const b = await open(server.port); await until(() => b.frames.length >= 1 && a.frames.length >= 2)
    expect(b.frames[0].peers.map((p: any) => p.id)).toEqual([a.frames[0].id])
    expect(a.frames[1]).toMatchObject({ type: 'join', id: b.frames[0].id })
    a.ws.send(JSON.stringify({ type: 'move', x: 0.25, y: 0.75 }))
    await until(() => b.frames.some((f) => f.type === 'cursor'))
    expect(b.frames.find((f) => f.type === 'cursor')).toEqual({ type: 'cursor', id: a.frames[0].id, x: 0.25, y: 0.75 })
    expect(a.frames.some((f) => f.type === 'cursor')).toBe(false)          // no echo to the sender
    a.ws.close(); await until(() => b.frames.some((f) => f.type === 'leave'))
    b.ws.close()
  })

  it('drops invalid messages without disconnecting the sender', async () => {
    server = createCursorServer({ port: 0 }); await server.ready
    const a = await open(server.port); const b = await open(server.port)
    a.ws.send('garbage'); a.ws.send(JSON.stringify({ type: 'move', x: 'no' })); a.ws.send(JSON.stringify({ type: 'move', x: 0.5, y: 0.5 }))
    await until(() => b.frames.some((f) => f.type === 'cursor'))
    expect(b.frames.filter((f) => f.type === 'cursor')).toHaveLength(1)
    a.ws.close(); b.ws.close()
  })

  it('rate-limits a flooding client', async () => {
    server = createCursorServer({ port: 0, maxMsgPerSec: 20 }); await server.ready
    const a = await open(server.port); const b = await open(server.port)
    for (let i = 0; i < 200; i++) a.ws.send(JSON.stringify({ type: 'move', x: 0.1, y: 0.1 }))
    await new Promise((r) => setTimeout(r, 400))
    const got = b.frames.filter((f) => f.type === 'cursor').length
    expect(got).toBeGreaterThan(0); expect(got).toBeLessThan(40)
    a.ws.close(); b.ws.close()
  })

  it('closes a client that sends an oversized frame', async () => {
    server = createCursorServer({ port: 0, maxPayload: 100 }); await server.ready
    const a = await open(server.port)
    const closed = new Promise<number>((res) => a.ws.on('close', (code) => res(code)))
    a.ws.send('x'.repeat(5000))
    expect(await closed).toBe(1009)
  })

  it('refuses connections beyond maxClients', async () => {
    server = createCursorServer({ port: 0, maxClients: 2 }); await server.ready
    const a = await open(server.port); const b = await open(server.port)
    const c = await open(server.port)
    const code = await new Promise<number>((res) => c.ws.on('close', (cd) => res(cd)))
    expect(code).toBe(1013); a.ws.close(); b.ws.close()
  })

  it('rejects connections from a disallowed Origin', async () => {
    server = createCursorServer({ port: 0, allowedOrigins: ['http://good.test'] }); await server.ready
    await expect(open(server.port, 'http://evil.test')).rejects.toThrow()
    const ok = await open(server.port, 'http://good.test'); ok.ws.close()
  })

  it('terminates a client that stops answering heartbeat pings', async () => {
    server = createCursorServer({ port: 0, heartbeatMs: 100 }); await server.ready
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}`, { autoPong: false })
    await new Promise((r) => ws.on('open', r))
    expect(server.clients).toBe(1)
    await until(() => server.clients === 0, 2000)
    const good = await open(server.port)
    await new Promise((r) => setTimeout(r, 450))
    expect(server.clients).toBe(1)               // a client that answers pings (the default) stays connected
    good.ws.close(); ws.terminate()
  })

  it('stores a sanitized name and shares it', async () => {
    server = createCursorServer({ port: 0 }); await server.ready
    const a = await open(server.port); const b = await open(server.port)
    await until(() => a.frames.length >= 2)
    b.ws.send(JSON.stringify({ type: 'name', name: '<script>x' }))
    await until(() => a.frames.some((f) => f.type === 'join' && f.name === 'scriptx'))
    a.ws.close(); b.ws.close()
  })
})
