import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    <nav>
      <a routerLink="/dashboard">Dashboard</a> |
      <a routerLink="/users">Users</a> |
      <a routerLink="/reports">Reports</a> |
      @if (auth.role(); as role) {
        <span>Role: {{ role }}</span>
        <button (click)="toggle()">Toggle role</button>
        <button (click)="logout()">Log out</button>
      } @else {
        <a routerLink="/login">Log in</a>
      }
    </nav>
    <router-outlet />
  `,
})
export class AppComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  toggle(): void {
    this.auth.login(this.auth.role() === 'admin' ? 'viewer' : 'admin');
  }

  logout(): void {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
