import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { canActivateAdmin, canActivateDashboard, hasRole } from './auth.guards';
import { AuthService, Role } from './auth.service';

describe('route guards', () => {
  let auth: AuthService;
  let router: Router;
  const state = {} as RouterStateSnapshot;
  const route = (data: Record<string, unknown> = {}) => ({ data }) as unknown as ActivatedRouteSnapshot;
  const run = (guard: typeof canActivateAdmin, r = route()) =>
    TestBed.runInInjectionContext(() => guard(r, state));
  const url = (result: unknown) => router.serializeUrl(result as UrlTree);

  beforeEach(() => {
    TestBed.configureTestingModule({});
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  describe('canActivateDashboard', () => {
    it('redirects anonymous users to /', () => {
      expect(url(run(canActivateDashboard))).toBe('/');
    });
    for (const role of ['user', 'admin'] as Role[]) {
      it('allows ' + role, () => {
        auth.login(role);
        expect(run(canActivateDashboard)).toBeTrue();
      });
    }
  });

  describe('canActivateAdmin', () => {
    it('redirects anonymous users to /', () => {
      expect(url(run(canActivateAdmin))).toBe('/');
    });
    it('redirects non-admin users to /dashboard with a denied notice', () => {
      auth.login('user');
      expect(url(run(canActivateAdmin))).toBe('/dashboard?denied=admin');
    });
    it('allows admins', () => {
      auth.login('admin');
      expect(run(canActivateAdmin)).toBeTrue();
    });
    it('blocks again after logout', () => {
      auth.login('admin');
      auth.logout();
      expect(run(canActivateAdmin)).not.toBeTrue();
    });
  });

  describe('hasRole (data-driven)', () => {
    it('allows matching role', () => {
      auth.login('admin');
      expect(run(hasRole, route({ role: 'admin' }))).toBeTrue();
    });
    it('rejects mismatched role', () => {
      auth.login('user');
      expect(url(run(hasRole, route({ role: 'admin' })))).toBe('/dashboard?denied=admin');
    });
    it('sends anonymous users home', () => {
      expect(url(run(hasRole, route({ role: 'admin' })))).toBe('/');
    });
  });
});
