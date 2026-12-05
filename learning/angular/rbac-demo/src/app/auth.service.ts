import { Injectable, computed, signal } from '@angular/core';

export type Role = 'guest' | 'user' | 'admin';

export interface User {
  name: string;
  role: Role;
}

/**
 * Client-side session state. NOTE: purely for UX. A real app must enforce the
 * same permissions on the server; anyone can edit JS or call the API directly.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _currentUser = signal<User | null>(null);

  readonly currentUser = this._currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this._currentUser() !== null);
  readonly isAdmin = computed(() => this._currentUser()?.role === 'admin');

  login(role: Role): void {
    this._currentUser.set({ name: role === 'admin' ? 'Ada Admin' : 'Uma User', role });
  }

  logout(): void {
    this._currentUser.set(null);
  }
}
