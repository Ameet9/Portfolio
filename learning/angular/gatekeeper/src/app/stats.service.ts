import { Injectable } from '@angular/core';
import { Observable, delay, of, throwError, timer, mergeMap } from 'rxjs';

export interface Stats {
  activeUsers: number;
  revenueCents: number;
}

@Injectable({ providedIn: 'root' })
export class StatsService {
  fail = false; // lets tests/demo exercise the resolver error path

  load(): Observable<Stats> {
    return this.fail
      ? timer(300).pipe(mergeMap(() => throwError(() => new Error('stats unavailable'))))
      : of({ activeUsers: 128, revenueCents: 4_599_00 }).pipe(delay(500));
  }
}
