import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, Role } from '../auth.service';

@Component({
  standalone: true,
  template: `
    <h2>Sign in (mock)</h2>
    <button (click)="signIn('viewer')">Sign in as viewer</button>
    <button (click)="signIn('admin')">Sign in as admin</button>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly returnUrl = input<string>(); // bound from ?returnUrl= via withComponentInputBinding

  signIn(role: Role): void {
    this.auth.login(role);
    const target = this.returnUrl();
    // Only follow same-app relative paths: prevents open-redirect via a crafted ?returnUrl=
    this.router.navigateByUrl(target && target.startsWith('/') && !target.startsWith('//') ? target : '/dashboard');
  }
}
