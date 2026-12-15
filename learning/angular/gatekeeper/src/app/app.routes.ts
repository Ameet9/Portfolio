import { Routes } from '@angular/router';
import { adminMatch, authGuard } from './guards';
import { statsResolver } from './resolvers';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'login', loadComponent: () => import('./features/login.component').then((m) => m.LoginComponent) },
  { path: 'denied', loadComponent: () => import('./features/pages').then((m) => m.DeniedComponent) },
  { path: 'error', loadComponent: () => import('./features/pages').then((m) => m.ErrorComponent) },
  {
    // Each feature is its own lazy chunk: not downloaded until visited.
    path: 'dashboard',
    canActivate: [authGuard],
    data: { role: 'viewer', preload: true },
    resolve: { stats: statsResolver },
    loadComponent: () => import('./features/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'users',
    canMatch: [adminMatch],
    canActivate: [authGuard],
    data: { role: 'admin' },
    loadComponent: () => import('./features/users.component').then((m) => m.UsersComponent),
  },
  {
    path: 'reports',
    canActivate: [authGuard],
    data: { role: 'admin' },
    loadComponent: () => import('./features/reports.component').then((m) => m.ReportsComponent),
  },
  { path: '**', loadComponent: () => import('./features/pages').then((m) => m.NotFoundComponent) },
];
