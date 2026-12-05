import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  template: `
    <h2>User dashboard</h2>
    @if (denied) {
      <p class="error" role="alert">Not authorized: the {{ denied }} area requires the {{ denied }} role.</p>
    }
    <p>Welcome, {{ auth.currentUser()?.name }} ({{ auth.currentUser()?.role }}).</p>
  `,
  styles: ['.error { color: #b00020; }'],
})
export class DashboardComponent {
  readonly auth = inject(AuthService);
  readonly denied = inject(ActivatedRoute).snapshot.queryParamMap.get('denied');
}
