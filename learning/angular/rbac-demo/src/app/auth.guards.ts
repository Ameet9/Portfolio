import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, Role } from './auth.service';

/** Any logged-in user may enter; everyone else goes to the public home page. */
export const canActivateDashboard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.createUrlTree(['/']);
};

/** Only admins; logged-in non-admins are sent to the dashboard with a notice. */
export const canActivateAdmin: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.currentUser()?.role === 'admin') {
    return true;
  }
  return auth.isLoggedIn()
    ? router.createUrlTree(['/dashboard'], { queryParams: { denied: 'admin' } })
    : router.createUrlTree(['/']);
};

/** Declarative variant: `data: { role: 'admin' }` on the route. */
export const hasRole: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const required = route.data['role'] as Role | undefined;
  const user = auth.currentUser();
  if (!user) {
    return router.createUrlTree(['/']);
  }
  if (!required || user.role === required) {
    return true;
  }
  return router.createUrlTree(['/dashboard'], { queryParams: { denied: required } });
};
