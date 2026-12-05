import { observeOnce, ObserverFactory } from './lazyObserver';

function fakeFactory() {
  const state = { cb: null as null | ((e: { isIntersecting: boolean }[]) => void), observed: 0, disconnected: 0, options: undefined as unknown };
  const factory: ObserverFactory = (cb, options) => {
    state.cb = cb;
    state.options = options;
    return { observe: () => { state.observed++; }, disconnect: () => { state.disconnected++; } };
  };
  return { state, factory };
}
const el = {} as Element;

describe('observeOnce', () => {
  it('passes options through and observes the element', () => {
    const { state, factory } = fakeFactory();
    observeOnce(el, () => {}, { rootMargin: '200px' }, factory);
    expect(state.observed).toBe(1);
    expect(state.options).toEqual({ rootMargin: '200px' });
  });

  it('does nothing until the element actually intersects', () => {
    const { state, factory } = fakeFactory();
    const onVisible = vi.fn();
    observeOnce(el, onVisible, {}, factory);
    state.cb!([{ isIntersecting: false }]);
    expect(onVisible).not.toHaveBeenCalled();
    expect(state.disconnected).toBe(0);
  });

  it('fires exactly once, then disconnects, even if more entries arrive', () => {
    const { state, factory } = fakeFactory();
    const onVisible = vi.fn();
    observeOnce(el, onVisible, {}, factory);
    state.cb!([{ isIntersecting: true }]);
    state.cb!([{ isIntersecting: true }]);
    expect(onVisible).toHaveBeenCalledTimes(1);
    expect(state.disconnected).toBe(1);
  });

  it('cleanup disconnects and suppresses a late callback (unmount before visible)', () => {
    const { state, factory } = fakeFactory();
    const onVisible = vi.fn();
    const cleanup = observeOnce(el, onVisible, {}, factory);
    cleanup();
    cleanup(); // idempotent
    state.cb!([{ isIntersecting: true }]);
    expect(onVisible).not.toHaveBeenCalled();
    expect(state.disconnected).toBeGreaterThanOrEqual(1);
  });

  it('fails open (loads immediately) when IntersectionObserver is unavailable', () => {
    const onVisible = vi.fn();
    const cleanup = observeOnce(el, onVisible, {}, null);
    expect(onVisible).toHaveBeenCalledTimes(1);
    expect(() => cleanup()).not.toThrow();
  });
});
