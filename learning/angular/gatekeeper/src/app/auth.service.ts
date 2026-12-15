import { Injectable, computed, signal } from '@angular/core';

export type Role = 'viewer' | 'admin';

/**
 * Mock auth: client-side state only. Guards built on this are a UX control;
 * the real boundary is server-side authorization on every API call.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _role = signal<Role | null>(null);

  readonly role = this._role.asReadonly();
  readonly isLoggedIn = computed(() => this._role() !== null);

  login(role: Role): void {
    this._role.set(role);
  }

  logout(): void {
    this._role.set(null);
  }

  hasRole(required: Role): boolean {
    const current = this._role();
    return current === 'admin' || current === required; // admin implies viewer
  }
}
