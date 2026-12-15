import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { AuthService, Role } from './auth.service';

/** Route `data: { role }` names the minimum role; defaults to any logged-in user. */
function requiredRole(data: Record<string, unknown> | undefined): Role | null {
  const role = data?.['role'];
  return role === 'admin' || role === 'viewer' ? role : null;
}

/** Logged-out -> /login (remembering where they wanted to go); wrong role -> /denied. Returns UrlTree, not false. */
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  const need = requiredRole(route.data);
  return !need || auth.hasRole(need) ? true : router.createUrlTree(['/denied']);
};

/** CanMatch: the route does not match at all, so a non-admin falls through to the wildcard 404 (path "looks" nonexistent). */
export const adminMatch: CanMatchFn = () => inject(AuthService).hasRole('admin');
