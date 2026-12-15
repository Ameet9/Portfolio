import { TestBed } from '@angular/core/testing';
import { Route } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { routes } from './app.routes';
import { SelectivePreloadStrategy } from './preloading';

describe('SelectivePreloadStrategy', () => {
  let strategy: SelectivePreloadStrategy;
  let loads: number;
  const load = () => { loads++; return of('chunk'); };

  beforeEach(() => {
    strategy = TestBed.inject(SelectivePreloadStrategy);
    loads = 0;
  });

  it('loads routes that opt in', async () => {
    const out = await firstValueFrom(strategy.preload({ path: 'a', data: { preload: true } } as Route, load));
    expect(out).toBe('chunk');
    expect(loads).toBe(1);
    expect(strategy.preloaded).toEqual(['a']);
  });

  it('skips routes without the flag or with a non-true flag', async () => {
    for (const r of [{ path: 'b' }, { path: 'c', data: { preload: false } }, { path: 'd', data: { preload: 'yes' } }]) {
      expect(await firstValueFrom(strategy.preload(r as Route, load))).toBeNull();
    }
    expect(loads).toBe(0);
  });

  it('app routes preload dashboard only, never admin areas', () => {
    const flagged = routes.filter((r) => r.data?.['preload'] === true).map((r) => r.path);
    expect(flagged).toEqual(['dashboard']);
  });
});
