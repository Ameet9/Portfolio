import { Routes } from '@angular/router';
import { HomeComponent } from './home.component';
import { DashboardComponent } from './dashboard.component';
import { canActivateAdmin, canActivateDashboard } from './auth.guards';

export const routes: Routes = [
  { path: '', component: HomeComponent, pathMatch: 'full' },
  { path: 'dashboard', component: DashboardComponent, canActivate: [canActivateDashboard] },
  {
    // Lazy: the admin chunk is only downloaded after the guard allows navigation.
    path: 'admin',
    canActivate: [canActivateAdmin],
    loadComponent: () => import('./admin/admin.component').then((m) => m.AdminComponent),
  },
  { path: '**', redirectTo: '' },
];
