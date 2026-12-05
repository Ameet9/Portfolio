import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, Role } from './auth.service';

@Component({
  selector: 'app-home',
  standalone: true,
  template: `
    <h2>Public home</h2>
    <p>Log in to try the guards. Then try deep-linking to <code>/admin</code> as a regular user.</p>
    <button (click)="login('user')">Login as user</button>
    <button (click)="login('admin')">Login as admin</button>
  `,
})
export class HomeComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  login(role: Role): void {
    this.auth.login(role);
    void this.router.navigateByUrl('/dashboard');
  }
}
