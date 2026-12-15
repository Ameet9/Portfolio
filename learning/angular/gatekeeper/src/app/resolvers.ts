import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Stats, StatsService } from './stats.service';

/** Runs after guards, before the component renders. On failure, redirect to /error instead of silently cancelling navigation. */
export const statsResolver: ResolveFn<Stats | RedirectCommand> = () => {
  const router = inject(Router);
  return inject(StatsService)
    .load()
    .pipe(catchError(() => of(new RedirectCommand(router.parseUrl('/error')))));
};
