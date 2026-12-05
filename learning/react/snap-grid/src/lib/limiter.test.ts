import { Limiter } from './limiter';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Limiter', () => {
  it('rejects invalid max', () => {
    expect(() => new Limiter(0)).toThrow();
    expect(() => new Limiter(1.5)).toThrow();
  });

  it('grants up to max immediately and queues the rest', async () => {
    const l = new Limiter(2);
    const slots = [l.acquire(), l.acquire(), l.acquire()];
    await tick();
    expect(l.activeCount).toBe(2);
    expect(l.queuedCount).toBe(1);
    slots.forEach((s) => s.release());
  });

  it('grants queued slots in FIFO order as slots free up', async () => {
    const l = new Limiter(1);
    const order: number[] = [];
    const a = l.acquire();
    const b = l.acquire();
    const c = l.acquire();
    b.ready.then(() => order.push(2));
    c.ready.then(() => order.push(3));
    a.release();
    await tick();
    expect(order).toEqual([2]);
    b.release();
    await tick();
    expect(order).toEqual([2, 3]);
    c.release();
    expect(l.activeCount).toBe(0);
  });

  it('release is idempotent and never over-frees', () => {
    const l = new Limiter(1);
    const a = l.acquire();
    a.release();
    a.release();
    expect(l.activeCount).toBe(0);
    const b = l.acquire();
    const c = l.acquire(); // must queue: double release must not have created extra capacity
    expect(l.queuedCount).toBe(1);
    b.release();
    c.release();
  });

  it('a queued slot released before it is granted leaves the queue and never resolves', async () => {
    const l = new Limiter(1);
    const a = l.acquire();
    const b = l.acquire();
    const granted = vi.fn();
    b.ready.then(granted);
    b.release();
    expect(l.queuedCount).toBe(0);
    a.release();
    await tick();
    expect(granted).not.toHaveBeenCalled();
    expect(l.activeCount).toBe(0);
  });

  it('never exceeds max concurrency under churn', async () => {
    const l = new Limiter(3);
    let peak = 0;
    await Promise.all(
      Array.from({ length: 40 }, async () => {
        const s = l.acquire();
        await s.ready;
        peak = Math.max(peak, l.activeCount);
        await tick();
        s.release();
      }),
    );
    expect(peak).toBeLessThanOrEqual(3);
    expect(l.activeCount).toBe(0);
  });
});
