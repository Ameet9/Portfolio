import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter, RedirectCommand, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, isObservable } from 'rxjs';
import { AuthService } from './auth.service';
import { adminMatch, authGuard } from './guards';
import { statsResolver } from './resolvers';
import { StatsService } from './stats.service';
import { routes } from './app.routes';

describe('Gatekeeper', () => {
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes, withComponentInputBinding())] });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  const guard = (data: Record<string, unknown>, url = '/x') =>
    TestBed.runInInjectionContext(() => authGuard({ data } as never, { url } as never));
  const ser = (r: unknown) => router.serializeUrl(r as UrlTree);

  describe('authGuard', () => {
    it('redirects logged-out users to /login with returnUrl, via UrlTree not false', () => {
      expect(ser(guard({ role: 'viewer' }, '/users'))).toBe('/login?returnUrl=%2Fusers');
    });
    it('allows a viewer on viewer routes', () => {
      auth.login('viewer');
      expect(guard({ role: 'viewer' })).toBeTrue();
    });
    it('sends a viewer away from admin routes to /denied', () => {
      auth.login('viewer');
      expect(ser(guard({ role: 'admin' }))).toBe('/denied');
    });
    it('allows admin everywhere (admin implies viewer)', () => {
      auth.login('admin');
      expect(guard({ role: 'admin' })).toBeTrue();
      expect(guard({ role: 'viewer' })).toBeTrue();
    });
    it('is reactive: flipping the role changes the outcome without a reload', () => {
      auth.login('admin');
      expect(guard({ role: 'admin' })).toBeTrue();
      auth.login('viewer');
      expect(ser(guard({ role: 'admin' }))).toBe('/denied');
      auth.logout();
      expect(ser(guard({ role: 'viewer' }))).toContain('/login');
    });
    it('ignores a malformed role in route data (any logged-in user passes)', () => {
      auth.login('viewer');
      expect(guard({ role: 'root' })).toBeTrue();
    });
  });

  describe('adminMatch (CanMatch)', () => {
    const match = () => TestBed.runInInjectionContext(() => adminMatch({} as never, [] as never));
    it('does not match for anonymous or viewer, matches for admin', () => {
      expect(match()).toBeFalse();
      auth.login('viewer');
      expect(match()).toBeFalse();
      auth.login('admin');
      expect(match()).toBeTrue();
    });
  });

  describe('statsResolver', () => {
    const resolve = () =>
      firstValueFrom(
        TestBed.runInInjectionContext(() => {
          const r = statsResolver({} as never, {} as never);
          if (!isObservable(r)) throw new Error('expected observable');
          return r;
        }),
      );
    it('emits stats on success', async () => {
      expect(await resolve()).toEqual(jasmine.objectContaining({ activeUsers: 128 }));
    });
    it('redirects to /error on failure instead of cancelling navigation', async () => {
      TestBed.inject(StatsService).fail = true;
      const result = await resolve();
      expect(result instanceof RedirectCommand).toBeTrue();
      expect(ser((result as RedirectCommand).redirectTo)).toBe('/error');
    });
  });

  describe('routing integration', () => {
    it('logged-out /dashboard lands on /login', async () => {
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl('/dashboard');
      expect(router.url).toBe('/login?returnUrl=%2Fdashboard');
    });
    it('logged-in viewer gets resolved stats rendered immediately', async () => {
      auth.login('viewer');
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl('/dashboard');
      expect(h.routeNativeElement?.textContent).toContain('Active users: 128');
    });
    it('viewer on /users falls through to 404 (CanMatch), not /denied', async () => {
      auth.login('viewer');
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl('/users');
      expect(router.url).toBe('/users');
      expect(h.routeNativeElement?.textContent).toContain('404');
    });
    it('viewer on /reports (CanActivate only) is redirected to /denied', async () => {
      auth.login('viewer');
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl('/reports');
      expect(router.url).toBe('/denied');
    });
    it('admin can open /users', async () => {
      auth.login('admin');
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl('/users');
      expect(h.routeNativeElement?.textContent).toContain('Users (admin)');
    });
    it('resolver failure ends on /error', async () => {
      auth.login('viewer');
      TestBed.inject(StatsService).fail = true;
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl('/dashboard');
      expect(router.url).toBe('/error');
    });
  });
});
