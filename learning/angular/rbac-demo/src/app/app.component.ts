import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    <nav>
      <a routerLink="/">Home</a> |
      <a routerLink="/dashboard">Dashboard</a> |
      <a routerLink="/admin">Admin</a>
      <span class="who">
        @if (auth.currentUser(); as user) {
          {{ user.name }} ({{ user.role }})
          <button (click)="logout()">Logout</button>
        } @else {
          Not logged in
        }
      </span>
    </nav>
    <main><router-outlet /></main>
  `,
  styles: ['nav { padding: 8px; border-bottom: 1px solid #ccc; } .who { float: right; } main { padding: 16px; }'],
})
export class AppComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }
}
