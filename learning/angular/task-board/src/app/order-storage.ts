import { Inject, Injectable, InjectionToken } from '@angular/core';

export const ORDER_KEY = 'task-board:order:v1';
const MAX_IDS = 100_000;

export type StoreLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Where the order is kept. A token (not a default parameter) so Angular's DI can actually construct the service. */
export const ORDER_STORE = new InjectionToken<StoreLike | null>('ORDER_STORE', {
  providedIn: 'root',
  factory: () => safeLocalStorage(),
});

/** Persists only the order (array of ids). Treats stored data as untrusted: corrupt or hostile values yield null. */
@Injectable({ providedIn: 'root' })
export class OrderStorage {
  constructor(@Inject(ORDER_STORE) private readonly store: StoreLike | null) {}

  load(): number[] | null {
    try {
      const raw = this.store?.getItem(ORDER_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length > MAX_IDS) return null;
      return parsed.every((v) => Number.isInteger(v)) ? (parsed as number[]) : null;
    } catch {
      return null;                                   // corrupt JSON or storage disabled
    }
  }

  save(ids: readonly number[]): boolean {
    try {
      this.store?.setItem(ORDER_KEY, JSON.stringify(ids));
      return this.store !== null;
    } catch {
      return false;                                  // quota exceeded / private mode: the board still works, it just won't persist
    }
  }

  clear(): void {
    try { this.store?.removeItem(ORDER_KEY); } catch { /* nothing useful to do */ }
  }
}

function safeLocalStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}
