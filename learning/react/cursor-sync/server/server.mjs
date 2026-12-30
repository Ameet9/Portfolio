// CursorSync relay server. Clients send normalized cursor positions; the server validates,
// rate-limits and fans them out to the other clients. It keeps no history and trusts nothing.
import { WebSocketServer } from 'ws'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const COLORS = ['#e4572e', '#17bebb', '#ffc914', '#76b041', '#7768ae', '#f28f3b']
const clamp01 = (n) => Math.min(1, Math.max(0, n))

export function sanitizeName(raw) {
  if (typeof raw !== 'string') return null
  const name = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 20)
  return name || null
}

/** Validate one client message. Returns a normalized message or null (drop). */
export function parseClientMessage(text) {
  let m
  try { m = JSON.parse(text) } catch { return null }
  if (!m || typeof m !== 'object') return null
  if (m.type === 'move') {
    if (typeof m.x !== 'number' || typeof m.y !== 'number' || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return null
    return { type: 'move', x: clamp01(m.x), y: clamp01(m.y) }
  }
  if (m.type === 'name') {
    const name = sanitizeName(m.name)
    return name ? { type: 'name', name } : null
  }
  return null
}

/** Token bucket: `perSecond` sustained, short bursts up to `perSecond`. */
export function makeLimiter(perSecond, now = () => Date.now()) {
  let tokens = perSecond, last = now()
  return () => {
    const t = now()
    tokens = Math.min(perSecond, tokens + ((t - last) / 1000) * perSecond)
    last = t
    if (tokens < 1) return false
    tokens -= 1
    return true
  }
}

export function createCursorServer({ port = 0, host = '127.0.0.1', maxClients = 50, maxMsgPerSec = 60,
  maxPayload = 512, allowedOrigins = null, heartbeatMs = 15000 } = {}) {
  const peers = new Map() // ws -> { id, name, color, x, y }
  const wss = new WebSocketServer({
    port, host, maxPayload,
    verifyClient: ({ origin }) => !allowedOrigins || allowedOrigins.includes(origin), // blocks cross-site WebSocket hijacking
  })
  const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)) }
  const broadcast = (from, msg) => { for (const ws of peers.keys()) if (ws !== from) send(ws, msg) }

  wss.on('connection', (ws) => {
    if (peers.size >= maxClients) return ws.close(1013, 'server full')
    const id = randomBytes(6).toString('hex')
    const me = { id, name: 'guest-' + id.slice(0, 4), color: COLORS[peers.size % COLORS.length], x: 0.5, y: 0.5 }
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })
    const allowed = makeLimiter(maxMsgPerSec)
    send(ws, { type: 'hello', id, color: me.color, name: me.name, peers: [...peers.values()] })
    peers.set(ws, me)
    broadcast(ws, { type: 'join', id, name: me.name, color: me.color })

    ws.on('message', (data) => {
      if (!allowed()) return // cursor positions are lossy by nature: dropping excess is safe
      const m = parseClientMessage(data.toString())
      if (!m) return
      if (m.type === 'move') { me.x = m.x; me.y = m.y; broadcast(ws, { type: 'cursor', id, x: m.x, y: m.y }) }
      else { me.name = m.name; broadcast(ws, { type: 'join', id, name: me.name, color: me.color }) }
    })
    ws.on('close', () => { peers.delete(ws); broadcast(ws, { type: 'leave', id }) })
    ws.on('error', () => ws.terminate())
  })

  // Heartbeat: a peer that vanished without closing (laptop lid, dropped Wi-Fi) never sends `close`.
  // Ping everyone each interval; terminate anyone who did not answer the previous ping.
  const beat = setInterval(() => {
    for (const ws of peers.keys()) {
      if (!ws.alive) { ws.terminate(); continue }
      ws.alive = false
      ws.ping()
    }
  }, heartbeatMs)
  wss.on('close', () => clearInterval(beat))
  const ready = new Promise((res) => wss.on('listening', res))
  return {
    wss, ready, // await `ready` before reading `port` when listening on port 0
    get port() { return wss.address().port },
    get clients() { return peers.size },
    close: () => new Promise((res) => { for (const ws of wss.clients) ws.terminate(); wss.close(() => res()) }),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = createCursorServer({ port: 8471, allowedOrigins: ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:8472'] })
  console.log('cursor relay on ws://127.0.0.1:8471')
  process.on('SIGINT', () => s.close().then(() => process.exit(0)))
}
