import { afterEach, describe, expect, it, vi } from 'vitest'
import { aggregateCsv, generateCsv, toCents } from './aggregate'
import { handle } from '../worker'
import { WorkerLike, WorkerPool } from './workerPool'
import type { WorkerRequest, WorkerResponse } from './protocol'

describe('aggregateCsv', () => {
  const csv = ['date,category,amount', '2026-01-05,books,10.50', '2026-01-20,books,0.25', '2026-02-01,games,99.99'].join('\n')

  it('totals by category and by month in integer cents', () => {
    const r = aggregateCsv(csv)
    expect(r.rows).toBe(3)
    expect(r.byCategoryCents).toEqual({ books: 1075, games: 9999 })
    expect(r.byMonthCents).toEqual({ '2026-01': 1075, '2026-02': 9999 })
  })

  it('avoids float drift: 0.1 + 0.2 style sums are exact', () => {
    const r = aggregateCsv('date,category,amount\n2026-01-01,a,0.10\n2026-01-01,a,0.20')
    expect(r.byCategoryCents.a).toBe(30)
  })

  it('counts malformed rows instead of throwing or poisoning totals', () => {
    const bad = ['date,category,amount', '2026-01-01,a,5', 'garbage', '2026-01-01,a,notnum', '2026-13x,a,1', '2026-01-01,,3', '2026-01-01,a,1,extra', '', '2026-01-02,a,5'].join('\r\n')
    const r = aggregateCsv(bad)
    expect(r.rows).toBe(2)
    expect(r.skipped).toBe(5)
    expect(r.byCategoryCents.a).toBe(1000)
  })

  it('rejects a file without the expected header', () => {
    expect(() => aggregateCsv('foo,bar\n1,2')).toThrow(/header/)
  })

  it('ignores hostile category names like __proto__', () => {
    const r = aggregateCsv('date,category,amount\n2026-01-01,__proto__,5')
    expect(r.byCategoryCents['__proto__']).toBe(500)
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined()
  })

  it('reports progress ending at 100', () => {
    const seen: number[] = []
    aggregateCsv(generateCsv(60_000), (p) => seen.push(p))
    expect(seen[seen.length - 1]).toBe(100)
    expect(seen.length).toBeGreaterThan(2)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
  })

  it('toCents rejects empty and non-numeric', () => {
    expect([toCents(''), toCents('x'), toCents(' '), toCents('Infinity')]).toEqual([null, null, null, null])
    expect([toCents('19.99'), toCents('0.07'), toCents('1e2')]).toEqual([1999, 7, 10000])
  })

  it('synthetic generator is deterministic and the right size', () => {
    expect(generateCsv(100)).toBe(generateCsv(100))
    expect(generateCsv(100).split('\n')).toHaveLength(101)
    expect(aggregateCsv(generateCsv(5000)).rows).toBe(5000)
  })
})

describe('worker handler', () => {
  it('posts progress then done for a string source', async () => {
    const out: WorkerResponse[] = []
    await handle({ id: 7, source: generateCsv(50_000) }, (r) => out.push(r))
    expect(out.every((m) => m.id === 7)).toBe(true)
    expect(out[out.length - 1]).toMatchObject({ type: 'done' })
    expect(out.some((m) => m.type === 'progress')).toBe(true)
  })

  it('reads a File inside the worker', async () => {
    const out: WorkerResponse[] = []
    const file = new File(['date,category,amount\n2026-03-03,x,1.00'], 'a.csv')
    await handle({ id: 1, source: file }, (r) => out.push(r))
    expect(out[out.length - 1]).toMatchObject({ type: 'done', result: { rows: 1 } })
  })

  it('reports errors as messages instead of throwing', async () => {
    const out: WorkerResponse[] = []
    await handle({ id: 2, source: 'nope' }, (r) => out.push(r))
    expect(out).toEqual([{ id: 2, type: 'error', message: expect.stringMatching(/header/) }])
  })
})

class FakeWorker implements WorkerLike {
  static all: FakeWorker[] = []
  onmessage: WorkerLike['onmessage'] = null
  onerror: WorkerLike['onerror'] = null
  terminated = false
  inbox: WorkerRequest[] = []
  constructor() { FakeWorker.all.push(this) }
  postMessage(m: WorkerRequest) { this.inbox.push(m) }
  terminate() { this.terminated = true }
  reply(msg: WorkerResponse) { this.onmessage?.({ data: msg }) }
}
const done = (id: number): WorkerResponse => ({ id, type: 'done', ms: 1, result: { rows: id, skipped: 0, byCategoryCents: {}, byMonthCents: {} } })

describe('WorkerPool', () => {
  afterEach(() => { FakeWorker.all = [] })

  it('spreads jobs over idle workers and queues the overflow', async () => {
    const pool = new WorkerPool(() => new FakeWorker(), 2)
    const jobs = [pool.run('a'), pool.run('b'), pool.run('c')]
    const [w1, w2] = FakeWorker.all
    expect(w1.inbox.length + w2.inbox.length).toBe(2)          // third job waits
    const first = [w1, w2].find((w) => w.inbox.length)!
    first.reply(done(first.inbox[0].id))
    expect(w1.inbox.length + w2.inbox.length).toBe(3)          // freed worker picked up the queued job
    FakeWorker.all.forEach((w) => w.inbox.forEach((m) => w.reply(done(m.id))))
    expect((await Promise.all(jobs)).length).toBe(3)
  })

  it('forwards progress and ignores stale messages', async () => {
    const pool = new WorkerPool(() => new FakeWorker(), 1)
    const seen: number[] = []
    const p = pool.run('x', (n) => seen.push(n))
    const w = FakeWorker.all[0]
    w.reply({ id: 999, type: 'progress', pct: 50 })             // not our job
    w.reply({ id: w.inbox[0].id, type: 'progress', pct: 40 })
    w.reply(done(w.inbox[0].id))
    await p
    expect(seen).toEqual([40])
  })

  it('rejects a job whose worker reports an error, and keeps serving', async () => {
    const pool = new WorkerPool(() => new FakeWorker(), 1)
    const bad = pool.run('x')
    const w = FakeWorker.all[0]
    w.reply({ id: w.inbox[0].id, type: 'error', message: 'boom' })
    await expect(bad).rejects.toThrow('boom')
    const ok = pool.run('y')
    w.reply(done(w.inbox[1].id))
    await expect(ok).resolves.toMatchObject({ type: 'done' })
  })

  it('replaces a crashed worker and fails only its job', async () => {
    const pool = new WorkerPool(() => new FakeWorker(), 1)
    const lost = pool.run('x')
    const queued = pool.run('y')
    FakeWorker.all[0].onerror?.(new Error('crash'))
    await expect(lost).rejects.toThrow(/crashed/)
    expect(FakeWorker.all[0].terminated).toBe(true)
    expect(FakeWorker.all).toHaveLength(2)                       // replacement spawned
    const w2 = FakeWorker.all[1]
    w2.reply(done(w2.inbox[0].id))
    await expect(queued).resolves.toMatchObject({ type: 'done' })
  })

  it('close() terminates every worker and rejects pending work', async () => {
    const pool = new WorkerPool(() => new FakeWorker(), 2)
    const jobs = [pool.run('a'), pool.run('b'), pool.run('c')]     // two running, one queued
    const settled = Promise.allSettled(jobs)
    pool.close()
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true)
    const results = await settled
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected'])
    await expect(pool.run('z')).rejects.toThrow('pool closed')
  })
})
