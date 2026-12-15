import { TestBed } from '@angular/core/testing';
import { ORDER_KEY, ORDER_STORE, OrderStorage } from './order-storage';
import { applyOrder, moveTask, toLogicalIndex } from './reorder';
import { TaskBoardComponent } from './task-board.component';
import { Task, filterTasks, generateTasks } from './task';

const ids = (ts: readonly Task[]) => ts.map((t) => t.id);
const arrayMove = <T>(a: readonly T[], from: number, to: number): T[] => {
  const c = [...a]; const [x] = c.splice(from, 1); c.splice(to, 0, x as T); return c;
};
class MemStore {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

describe('generateTasks', () => {
  it('is deterministic with unique sequential ids', () => {
    expect(generateTasks(50)).toEqual(generateTasks(50));
    expect(ids(generateTasks(5))).toEqual([1, 2, 3, 4, 5]);
  });
  it('rejects absurd counts', () => {
    expect(() => generateTasks(-1)).toThrowError(RangeError);
    expect(() => generateTasks(1e9)).toThrowError(RangeError);
    expect(() => generateTasks(1.5)).toThrowError(RangeError);
  });
});

describe('moveTask (pure reorder logic)', () => {
  const all = generateTasks(12);

  it('with no filter it equals a plain array move, in both directions', () => {
    expect(ids(moveTask(all, all, 2, 7))).toEqual(ids(arrayMove(all, 2, 7)));
    expect(ids(moveTask(all, all, 7, 2))).toEqual(ids(arrayMove(all, 7, 2)));
    expect(ids(moveTask(all, all, 0, 11))).toEqual(ids(arrayMove(all, 0, 11)));
    expect(ids(moveTask(all, all, 11, 0))).toEqual(ids(arrayMove(all, 11, 0)));
  });

  it('with a filter, the view index is NOT the full-array index (the real bug)', () => {
    const view = filterTasks(all, 'done');
    expect(view.length).toBeGreaterThan(2);
    const naive = ids(arrayMove(all, 0, 1));                            // what splicing at the view index would do
    const right = moveTask(all, view, 0, 1);
    expect(ids(right)).not.toEqual(naive);
    expect(ids(filterTasks(right, 'done'))).toEqual(ids(arrayMove(view, 0, 1)));   // the visible result is what the user dragged
  });

  it('property: for random filters and moves, the view is an array-move of the old view and hidden tasks keep their order', () => {
    const big = generateTasks(200, 9);
    let seed = 1; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let k = 0; k < 500; k++) {
      const f = (['all', 'todo', 'in-progress', 'done'] as const)[rnd(4)]!;
      const view = filterTasks(big, f);
      const from = rnd(view.length), to = rnd(view.length);
      const out = moveTask(big, view, from, to);
      expect(out.length).toBe(big.length);
      expect(new Set(ids(out)).size).toBe(big.length);                  // nothing lost or duplicated
      expect(ids(filterTasks(out, f))).toEqual(ids(arrayMove(view, from, to)));
      const hidden = (ts: readonly Task[]) => (f === 'all' ? [] : ids(ts.filter((t) => t.status !== f)));
      expect(hidden(out)).toEqual(hidden(big));                          // tasks the user can't see did not reorder
    }
  });

  it('does not mutate its inputs and ignores invalid indices', () => {
    const copy = ids(all);
    moveTask(all, all, 1, 5);
    expect(ids(all)).toEqual(copy);
    for (const [f, t] of [[-1, 2], [2, 99], [1.5, 2], [3, 3]] as const) expect(ids(moveTask(all, all, f, t))).toEqual(copy);
  });

  it('refuses to guess when the moved task is not in the full list', () => {
    const stranger: Task = { id: 999, title: 'x', status: 'todo' };
    expect(ids(moveTask(all, [stranger, all[0]!], 0, 1))).toEqual(ids(all));
  });

  it('maps rendered index to logical index', () => expect(toLogicalIndex(120, 3)).toBe(123));
});

describe('applyOrder', () => {
  const tasks = generateTasks(5);
  it('restores a saved order, drops unknown/duplicate ids and appends new tasks', () => {
    expect(ids(applyOrder(tasks, [4, 2, 99, 2, 1]))).toEqual([4, 2, 1, 3, 5]);
  });
  it('returns the original order when nothing was saved', () => expect(ids(applyOrder(tasks, null))).toEqual([1, 2, 3, 4, 5]));
});

describe('OrderStorage', () => {
  it('round-trips an order', () => {
    const s = new OrderStorage(new MemStore());
    expect(s.save([3, 1, 2])).toBeTrue();
    expect(s.load()).toEqual([3, 1, 2]);
  });
  it('treats corrupt or hostile stored data as "nothing saved"', () => {
    for (const raw of ['{not json', '{"a":1}', '["x"]', '[1.5]', 'null', '']) {
      const m = new MemStore(); m.setItem(ORDER_KEY, raw);
      expect(new OrderStorage(m).load()).withContext(raw).toBeNull();
    }
  });
  it('survives storage that throws (quota / privacy mode) and a missing store', () => {
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('x'); } };
    const s = new OrderStorage(throwing);
    expect(s.load()).toBeNull(); expect(s.save([1])).toBeFalse(); expect(() => s.clear()).not.toThrow();
    expect(new OrderStorage(null).save([1])).toBeFalse();
  });
});

describe('OrderStorage via real dependency injection', () => {
  it('can be constructed by the injector (regression: a default constructor parameter broke DI at runtime)', () => {
    TestBed.configureTestingModule({});
    const s = TestBed.inject(OrderStorage);
    expect(s).toBeInstanceOf(OrderStorage);
  });
  it('uses whatever ORDER_STORE provides', () => {
    const mem = new MemStore();
    TestBed.configureTestingModule({ providers: [{ provide: ORDER_STORE, useValue: mem }] });
    TestBed.inject(OrderStorage).save([2, 1]);
    expect(mem.getItem(ORDER_KEY)).toBe('[2,1]');
  });
});

describe('TaskBoardComponent', () => {
  let mem: MemStore;
  const make = (seed?: number[]) => {
    mem = new MemStore();
    if (seed) mem.setItem(ORDER_KEY, JSON.stringify(seed));
    TestBed.configureTestingModule({ providers: [{ provide: ORDER_STORE, useValue: mem }] });
    const fixture = TestBed.createComponent(TaskBoardComponent);
    fixture.detectChanges();
    return fixture;
  };

  it('renders only a small window of 5,000 tasks', async () => {
    const fixture = make();
    (fixture.nativeElement as HTMLElement).style.display = 'block';
    await fixture.whenStable(); fixture.detectChanges(); await new Promise((r) => setTimeout(r, 50)); fixture.detectChanges();
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('.row').length;
    expect(fixture.componentInstance.view().length).toBe(5000);
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(60);
  });

  it('move() reorders the filtered view and persists the new order', () => {
    const c = make().componentInstance;
    c.filter.set('done');
    const before = c.view();
    const [a, b] = [before[0]!, before[1]!];
    c.move(0, 1);
    expect(ids(c.view()).slice(0, 2)).toEqual([b.id, a.id]);
    expect(JSON.parse(mem.getItem(ORDER_KEY)!).length).toBe(5000);
  });

  it('restores a persisted order on startup', () => {
    const c = make([3, 2, 1]).componentInstance;
    expect(ids(c.tasks()).slice(0, 4)).toEqual([3, 2, 1, 4]);
  });

  it('reset() clears storage and restores the original order', () => {
    const c = make([3, 2, 1]).componentInstance;
    c.reset();
    expect(mem.getItem(ORDER_KEY)).toBeNull();
    expect(ids(c.tasks()).slice(0, 3)).toEqual([1, 2, 3]);
  });
});
