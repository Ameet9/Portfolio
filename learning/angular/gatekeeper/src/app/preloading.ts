import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, of } from 'rxjs';

/**
 * Preload only routes that opt in with `data: { preload: true }` (after the app has loaded).
 * Middle ground between "load only on visit" (slow first click) and PreloadAllModules (wastes
 * mobile data on pages most users never open, e.g. admin screens).
 * Preloading fetches code only: guards and resolvers still run on actual navigation, and the
 * JS chunks are public anyway, so this does not weaken access control.
 */
@Injectable({ providedIn: 'root' })
export class SelectivePreloadStrategy implements PreloadingStrategy {
  readonly preloaded: string[] = [];   // exposed for tests / debugging

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (route.data?.['preload'] === true && route.path !== undefined) {
      this.preloaded.push(route.path);
      return load();
    }
    return of(null);
  }
}
