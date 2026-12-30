import { useCallback, useEffect, useRef, useState } from 'react'
import { applyMessage, backoffDelay, parseServerMessage, markIdle, throttleLatest, type CursorMap } from './cursors'

export type Status = 'connecting' | 'open' | 'reconnecting'
export interface SocketLike {
  send(data: string): void
  close(): void
  onopen: ((e?: unknown) => void) | null
  onmessage: ((e: { data: unknown }) => void) | null
  onclose: ((e?: unknown) => void) | null
  onerror: ((e?: unknown) => void) | null
}
export interface Options {
  url: string
  name?: string
  makeSocket?: (url: string) => SocketLike
  ttlMs?: number
  sendIntervalMs?: number
  random?: () => number
}

const defaultSocket = (u: string) => new WebSocket(u) as unknown as SocketLike

export function useCursorSync({ url, name, makeSocket = defaultSocket, ttlMs = 5000, sendIntervalMs = 33,
  random = Math.random }: Options) {
  // Tuning options live in a ref so an inline function or a new number each render can never
  // tear down and reopen the connection. Only `url` and `name` should reconnect.
  const opts = useRef({ makeSocket, ttlMs, sendIntervalMs, random })
  opts.current = { makeSocket, ttlMs, sendIntervalMs, random }
  const [status, setStatus] = useState<Status>('connecting')
  const [cursors, setCursors] = useState<CursorMap>({})
  const [selfId, setSelfId] = useState<string | null>(null)
  const sock = useRef<SocketLike | null>(null)
  const selfRef = useRef<string | null>(null)
  const sendMove = useRef<(x: number, y: number) => void>(() => {})

  useEffect(() => {
    let disposed = false, attempt = 0, retry: ReturnType<typeof setTimeout> | null = null
    const throttled = throttleLatest((x: number, y: number) => {
      if (sock.current) sock.current.send(JSON.stringify({ type: 'move', x, y }))
    }, opts.current.sendIntervalMs)
    sendMove.current = throttled

    const connect = () => {
      const ws = opts.current.makeSocket(url)
      sock.current = ws
      ws.onopen = () => {
        if (disposed || sock.current !== ws) return
        attempt = 0; setStatus('open')
        if (name) ws.send(JSON.stringify({ type: 'name', name }))
      }
      ws.onmessage = (e) => {
        if (disposed || sock.current !== ws) return
        const msg = parseServerMessage(e.data)
        if (!msg) return // malformed or hostile frame: drop it
        if (msg.type === 'hello') { selfRef.current = msg.id; setSelfId(msg.id) }
        setCursors((s) => applyMessage(s, msg, Date.now(), selfRef.current))
      }
      ws.onclose = () => {
        if (disposed || sock.current !== ws) return
        sock.current = null; setStatus('reconnecting'); setCursors({})
        retry = setTimeout(connect, backoffDelay(attempt++, 500, 15_000, opts.current.random))
      }
      ws.onerror = () => { /* a close always follows; reconnect is handled there */ }
    }
    connect()
    const sweep = setInterval(() => setCursors((s) => markIdle(s, Date.now(), opts.current.ttlMs)), 1000)
    return () => {
      disposed = true
      throttled.cancel(); if (retry) clearTimeout(retry); clearInterval(sweep)
      const ws = sock.current; sock.current = null
      if (ws) { ws.onclose = null; ws.close() }
    }
  }, [url, name])

  const move = useCallback((x: number, y: number) => sendMove.current(x, y), [])
  return { status, cursors, selfId, move }
}
